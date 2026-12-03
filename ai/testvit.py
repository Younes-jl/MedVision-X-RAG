
from src.inference.vit_predictor import ViTPredictor

MODEL_PATH = "artifacts/vit/vit_best_model.pth"

IMAGE_PATH = "datasets/raw/test/NORMAL/NorMAL.png"

predictor = ViTPredictor(MODEL_PATH)

result = predictor.predict(IMAGE_PATH)

print("\n===== ViT Prediction =====")
print("Model :", result["model"])
print("Prediction :", result["prediction"])
print("Probability NORMAL :", result["probability_normal"])
print("Probability PNEUMONIA :", result["probability_pneumonia"])
print("Device :", result["device"])
