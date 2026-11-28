
from src.inference.xgboost_predictor import XGBoostPredictor

# Charger le modèle XGBoost entraîné
predictor = XGBoostPredictor(
    model_path="artifacts/XgBoost/xgboost_model.json",
    threshold=0.79
)

# Chemin de la même image utilisée pour le CNN
image_path = "datasets/raw/test/PNEUMONIA/image.png"

# Effectuer la prédiction
result = predictor.predict(image_path)

print("\n===== XGBOOST PREDICTION =====")
print("Model :", result["model"])
print("Prediction :", result["prediction"])

print(
    "Probability pneumonia :",
    round(result["probability_pneumonia"] * 100, 2),
    "%"
)

print("Threshold :", result["threshold"])
