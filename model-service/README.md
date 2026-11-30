# Model service (FastAPI template)

The price estimator's Node backend does **not** contain the ML model. It calls
an HTTP model service. This directory is a ready template for that service:
it loads a trained model file and exposes the one endpoint the backend needs.

## Contract

```
POST /predict
Body:    the property features as JSON (city, district, property_type,
         area_sqm, bedrooms, bathrooms, floor, year_built, has_parking,
         has_elevator, has_garden, has_pool, description)
200:     { "price": 4250000, "low": 3900000, "high": 4600000, "model_version": "v1.2" }
         ("low"/"high" are optional; "model_version" should identify the model)
```

Point the backend at it with `MODEL_URL=http://<host>:8000/predict`. If the
service is protected, set `API_KEY` here and the same value as `MODEL_API_KEY`
on the backend. If the service is down or answers badly, the backend falls
back to its labelled placeholder formula and the UI says so — the user never
sees a number that pretends to come from the trained model.

## Plugging in the real trained model

1. Put the trained file here: pickle/joblib (`.joblib`, `.pkl`) or ONNX (`.onnx`).
2. `MODEL_FILE=<file>` (default `model.joblib`), `MODEL_VERSION=<name>` so the
   UI and history show which model answered.
3. Adapt `to_vector()` in `main.py` to the exact training pipeline (column
   order, encodings). That is the only function that changes.
4. `pip install -r requirements.txt` then
   `uvicorn main:app --host 0.0.0.0 --port 8000`.

## Trying it before the real model exists

`python make_example_model.py` writes a small **placeholder** `model.joblib`
(clearly labelled, fitted on synthetic data — not a real model). With that
file present, the service answers `/predict` end to end, so the whole
integration can be tested before the data team delivers anything.
