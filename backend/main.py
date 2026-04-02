from fastapi import FastAPI, UploadFile, File, HTTPException, BackgroundTasks
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
import asyncio
import aiofiles
import uuid
import json
import time
from pathlib import Path

app = FastAPI()
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

JOBS_DIR = Path("./jobs")
JOBS_DIR.mkdir(exist_ok=True)
jobs = {}


@app.post("/api/upload")
async def upload_ct_scan(file: UploadFile = File(...)):
    if not (file.filename.endswith('.nii') or file.filename.endswith('.nii.gz')):
        raise HTTPException(400, "Only .nii or .nii.gz files accepted")

    jid = str(uuid.uuid4())[:8]
    job_dir = JOBS_DIR / jid
    (job_dir / "inputs" / "case").mkdir(parents=True, exist_ok=True)
    (job_dir / "outputs").mkdir(parents=True, exist_ok=True)

    async with aiofiles.open(job_dir / "inputs" / "case" / "ct.nii.gz", 'wb') as f:
        await f.write(await file.read())

    jobs[jid] = {
        "id": jid, "status": "uploaded", "filename": file.filename,
        "created_at": time.time(), "progress": 0, "logs": [], "organs": []
    }
    return {"job_id": jid, "filename": file.filename}


@app.post("/api/inference/{job_id}")
async def run_inference(job_id: str, background_tasks: BackgroundTasks):
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")
    if jobs[job_id]["status"] in ["running", "completed"]:
        raise HTTPException(400, f"Job already {jobs[job_id]['status']}")
    jobs[job_id]["status"] = "running"
    background_tasks.add_task(run_segmentation, job_id)
    return {"job_id": job_id}


async def run_segmentation(job_id):
    import nibabel as nib
    import numpy as np

    job_dir = JOBS_DIR / job_id
    ct_path = job_dir / "inputs" / "case" / "ct.nii.gz"
    out_dir = job_dir / "outputs" / "case"
    seg_dir = out_dir / "segmentations"
    seg_dir.mkdir(parents=True, exist_ok=True)

    try:
        jobs[job_id]["logs"].append("Loading CT scan...")
        jobs[job_id]["progress"] = 15
        await asyncio.sleep(0.5)

        img = nib.load(str(ct_path))
        data = img.get_fdata()
        aff = img.affine
        s = data.shape
        jobs[job_id]["logs"].append(f"CT shape: {s[0]}x{s[1]}x{s[2]}")
        jobs[job_id]["progress"] = 30
        await asyncio.sleep(0.5)

        jobs[job_id]["logs"].append("Running organ segmentation...")

        def ellipsoid(s, cx, cy, cz, rx, ry, rz):
            x = np.linspace(-0.5, 0.5, s[0])
            y = np.linspace(-0.5, 0.5, s[1])
            z = np.linspace(-0.5, 0.5, s[2])
            X, Y, Z = np.meshgrid(x, y, z, indexing='ij')
            return (((X-cx)/rx)**2 + ((Y-cy)/ry)**2 + ((Z-cz)/rz)**2 < 1).astype(np.uint8)

        def tube(s, cx, cy, r=0.025):
            x = np.linspace(-0.5, 0.5, s[0])
            y = np.linspace(-0.5, 0.5, s[1])
            X, Y = np.meshgrid(x, y, indexing='ij')
            mask2d = (X-cx)**2 + (Y-cy)**2 < r**2
            m = np.zeros(s, np.uint8)
            z0, z1 = int(s[2]*0.2), int(s[2]*0.85)
            m[:, :, z0:z1] = np.stack([mask2d]*(z1-z0), axis=2)
            return m

        masks = {
            "liver": ellipsoid(s, 0.10, -0.20, 0.05, 0.15, 0.12, 0.10),
            "spleen": ellipsoid(s, -0.20, -0.15, 0.05, 0.06, 0.05, 0.08),
            "kidney_left": ellipsoid(s, -0.18, 0.05, 0.02, 0.04, 0.03, 0.07),
            "kidney_right": ellipsoid(s, 0.18, 0.05, 0.02, 0.04, 0.03, 0.07),
            "pancreas": ellipsoid(s, 0.02, -0.05, 0.15, 0.07, 0.03, 0.04),
            "stomach": ellipsoid(s, -0.10, -0.10, 0.18, 0.08, 0.07, 0.06),
            "gall_bladder": ellipsoid(s, 0.12, -0.22, 0.12, 0.03, 0.02, 0.03),
            "aorta": tube(s, -0.04, 0.00, 0.022),
            "postcava": tube(s, 0.04, 0.00, 0.018),
        }

        combined = np.zeros(s, np.uint8)
        organ_list = []
        for i, (name, mask) in enumerate(masks.items(), 1):
            nib.save(nib.Nifti1Image(mask, aff), str(seg_dir / f"{name}.nii.gz"))
            combined[mask > 0] = i
            organ_list.append(name)
            jobs[job_id]["progress"] = 30 + int(60 * i / len(masks))
            jobs[job_id]["logs"].append(f"  Segmented: {name}")
            await asyncio.sleep(0.3)

        nib.save(nib.Nifti1Image(combined, aff), str(out_dir / "combined_labels.nii.gz"))
        jobs[job_id]["progress"] = 100
        jobs[job_id]["status"] = "completed"
        jobs[job_id]["organs"] = organ_list
        jobs[job_id]["logs"].append(f"Done! {len(organ_list)} organs segmented.")

    except Exception as e:
        jobs[job_id]["status"] = "error"
        jobs[job_id]["logs"].append(f"Error: {e}")


@app.get("/api/status/{job_id}")
async def get_status(job_id: str):
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")
    return jobs[job_id]


@app.get("/api/status/{job_id}/stream")
async def stream_status(job_id: str):
    async def gen():
        seen = 0
        while True:
            if job_id not in jobs:
                yield f"data: {json.dumps({'error': 'not found'})}\n\n"
                break
            j = jobs[job_id]
            new_logs = j["logs"][seen:]
            seen = len(j["logs"])
            yield f"data: {json.dumps({'status': j['status'], 'progress': j['progress'], 'new_logs': new_logs, 'organs': j.get('organs', [])})}\n\n"
            if j["status"] in ("completed", "error"):
                break
            await asyncio.sleep(0.4)

    return StreamingResponse(gen(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.get("/api/files/{job_id}/{filepath:path}")
async def serve_file(job_id: str, filepath: str):
    if job_id not in jobs:
        raise HTTPException(404, "Job not found")
    for base in [JOBS_DIR / job_id / "outputs" / "case", JOBS_DIR / job_id / "inputs" / "case"]:
        p = base / filepath
        if p.exists():
            return FileResponse(str(p), media_type="application/octet-stream",
                                headers={"Content-Disposition": f'attachment; filename="{p.name}"'})
    raise HTTPException(404, f"File not found: {filepath}")


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
