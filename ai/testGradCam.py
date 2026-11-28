
from src.explainability.gradcam import CNNGradCAM

explainer = CNNGradCAM(
    model_path="artifacts/cnn/best_model.pth"
)

result = explainer.generate(
    image_path="datasets/raw/test/PNEUMONIA/fx43.jpg",
    output_path="gradcam_result.png"
)

print("\n===== GRAD-CAM RESULT =====")
print("Model :", result["model"])
print("Prediction :", result["prediction"])
print(
    "Probability pneumonia :",
    f'{result["probability_pneumonia"] * 100:.2f}%'
)
print("Explained class :", result["explained_class"])
print("Saved image :", result["output_path"])
