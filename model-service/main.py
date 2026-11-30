"""
Model service template for the Real Estate Price Estimator.

This is the PRIMARY integration path for the trained model: the Node server
posts property features here (MODEL_URL points at this service's /predict)
and shows whatever price comes back, labelled with the model_version.

How to plug in the real trained model:
  1. Save the trained model file next to this file (pickle/joblib or ONNX).
  2. Set MODEL_FILE to its path (default: model.joblib).
  3. Adapt to_vector() below so the features match the training pipeline
     (column order, encodings). Everything else stays as is.
  4. Run:  uvicorn main:app --host 0.0.0.0 --port 8000
  5. Set MODEL_URL=http://<this-host>:8000/predict on the Node server
     (and MODEL_API_KEY there too if you protect this service with a token).

Run make_example_model.py once to generate a small PLACEHOLDER model file
(clearly labelled, not real ML) so the service works end to end out of the box.
"""

import os
from pathlib import Path

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel

MODEL_FILE = os.environ.get("MODEL_FILE", "model.joblib")
MODEL_VERSION = os.environ.get("MODEL_VERSION", Path(MODEL_FILE).name)
API_KEY = os.environ.get("API_KEY")  # optional; must match MODEL_API_KEY on the Node server

app = FastAPI(title="Real estate model service", version=MODEL_VERSION)


class Features(BaseModel):
    # Mirrors featuresSchema in server/src/schema.js. Extra fields are allowed
    # so the Node server can send its full payload; use what the model needs.
    city: str
    district: str | None = None
    property_type: str
    area_sqm: float
    bedrooms: int
    bathrooms: int
    floor: int = 0
    year_built: int | None = None
    has_parking: bool = False
    has_elevator: bool = False
    has_garden: bool = False
    has_pool: bool = False
    description: str | None = None

    model_config = {"extra": "ignore"}


def load_model():
    if not os.path.exists(MODEL_FILE):
        return None
    if MODEL_FILE.endswith(".onnx"):
        import onnxruntime as ort  # optional dependency

        return ("onnx", ort.InferenceSession(MODEL_FILE))
    import joblib

    return ("joblib", joblib.load(MODEL_FILE))


loaded = load_model()


def to_vector(f: Features):
    """Adapt this to the real training pipeline: same columns, same order,
    same encodings the model was trained with. This default matches
    make_example_model.py and is only a placeholder."""
    city_base = {"cairo": 30000, "giza": 24000, "alexandria": 20000, "new cairo": 38000}
    type_mult = {"apartment": 1.0, "studio": 0.9, "duplex": 1.15, "townhouse": 1.25, "villa": 1.5}
    return [[
        f.area_sqm,
        f.bedrooms,
        f.bathrooms,
        f.floor,
        f.year_built or 2010,
        float(f.has_parking),
        float(f.has_elevator),
        float(f.has_garden),
        float(f.has_pool),
        city_base.get(f.city.lower(), 18000) * type_mult.get(f.property_type, 1.0),
    ]]


@app.get("/health")
def health():
    return {"ok": loaded is not None, "model_file": MODEL_FILE, "model_version": MODEL_VERSION}


@app.post("/predict")
def predict(f: Features, authorization: str | None = Header(default=None)):
    if API_KEY and authorization != f"Bearer {API_KEY}":
        raise HTTPException(status_code=401, detail="bad api key")
    if loaded is None:
        raise HTTPException(status_code=503, detail=f"model file not found: {MODEL_FILE}")
    kind, model = loaded
    if kind == "onnx":
        import numpy as np

        name = model.get_inputs()[0].name
        price = float(model.run(None, {name: np.array(to_vector(f), dtype=np.float32)})[0][0][0])
    else:
        price = float(model.predict(to_vector(f))[0])
    price = max(price, 0)
    return {
        "price": round(price),
        # Optional: fill these if the model can give an interval (e.g. quantiles).
        "low": None,
        "high": None,
        "model_version": MODEL_VERSION,
    }
