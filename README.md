# CT Inference Demo

A web app for CT scan organ segmentation. Upload a NIfTI CT scan (`.nii` / `.nii.gz`) and get segmentation masks for 9 abdominal organs with an interactive 3D viewer.


## What's needed:

- Python 3.9+
- Node.js 18+

## Setup

**1. Backend**

```bash
cd backend
pip install -r requirements.txt
python main.py
```

Runs on http://localhost:8000

**2. Frontend** (separate terminal)

```bash
cd frontend
npm install
npm run dev
```

Runs on http://localhost:5173 — open this in your browser.

## Usage

1. Upload a .nii or .nii.gz CT scan file
2. Wait for segmentation to complete
3. Explore the results in the 3D viewer
