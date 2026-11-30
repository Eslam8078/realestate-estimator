"""
Create a PLACEHOLDER model file so the service runs end to end out of the box.

THIS IS NOT A REAL TRAINED MODEL. It fits a tiny scikit-learn model on a few
hundred synthetic rows generated from a hand-written rule. Its only purpose is
to prove the plumbing (load file -> /predict -> Node server) before the data
team delivers the real trained model. Replace model.joblib with the real file
and adapt to_vector() in main.py to its training pipeline.

Run:  python make_example_model.py   ->  writes model.joblib
"""

import random

import joblib
from sklearn.ensemble import GradientBoostingRegressor

random.seed(7)

ROWS = 400
X, y = [], []
for _ in range(ROWS):
    city_base = random.choice([30000, 24000, 20000, 38000])
    type_mult = random.choice([1.0, 0.9, 1.15, 1.25, 1.5])
    area = random.uniform(40, 400)
    bedrooms = random.randint(0, 5)
    bathrooms = random.randint(1, 3)
    floor = random.randint(0, 12)
    year = random.randint(1985, 2026)
    parking, elevator, garden, pool = (random.random() > 0.5 for _ in range(4))
    per_sqm = city_base * type_mult * random.uniform(0.85, 1.2)
    X.append([area, bedrooms, bathrooms, floor, year, float(parking), float(elevator), float(garden), float(pool), city_base * type_mult])
    y.append(per_sqm * area)

model = GradientBoostingRegressor(random_state=7).fit(X, y)
joblib.dump(model, "model.joblib")
print("wrote model.joblib (PLACEHOLDER, not a real trained model)")
