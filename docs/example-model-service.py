"""Example of what the data scientist's service must look like (Flask, ~15 lines).
Any language/framework works. Contract: POST JSON features -> JSON {price, low?, high?, model_version}.
Run: pip install flask && python example-model-service.py   then set MODEL_URL=http://localhost:8000/predict
"""
from flask import Flask, request, jsonify

app = Flask(__name__)
# model = joblib.load("model.pkl")   # <- the real trained model goes here

@app.post("/predict")
def predict():
    f = request.get_json()
    # price = float(model.predict([[f["area_sqm"], f["bedrooms"], ...]])[0])   # <- real prediction
    price = 30000 * f["area_sqm"]  # placeholder
    return jsonify(price=price, low=price * 0.9, high=price * 1.1, model_version="example-0")

app.run(port=8000)
