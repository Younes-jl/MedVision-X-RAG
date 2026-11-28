
from src.inference.predictor import CNNPredictor

# Charger le modèle
predictor = CNNPredictor(
    model_path="artifacts/cnn/best_model.pth"
)

# Remplacer par le chemin d'une vraie image
image_path = "datasets/raw/test/PNEUMONIA/image.png"

# Effectuer la prédiction
result = predictor.predict_image(image_path)

print("\n===== CNN PREDICTION =====")
print("Classe :", result["prediction"])
print(
    "Probabilité PNEUMONIA :",
    round(result["probability_pneumonia"] * 100, 2),
    "%"
)
print("Seuil :", result["threshold"])