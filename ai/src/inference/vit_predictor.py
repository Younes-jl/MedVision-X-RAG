
import torch
import torch.nn.functional as F

from PIL import Image
from torchvision import transforms
from src.models.vit import create_vit_model


class ViTPredictor:

    def __init__(self, model_path):

        self.device = torch.device(
            "cuda" if torch.cuda.is_available() else "cpu"
        )

        # Initialisation de l'architecture
        self.model = create_vit_model(num_classes=2)
        # Chargement du checkpoint entraîné
        checkpoint = torch.load(
            model_path,
            map_location=self.device,
            weights_only=True
        )

        self.model.load_state_dict(
            checkpoint["model_state_dict"]
        )

        self.model = self.model.to(self.device)
        self.model.eval()

        self.class_names = ["NORMAL", "PNEUMONIA"]

        # Prétraitement identique à celui utilisé lors
        # de l'entraînement et de l'évaluation du ViT
        self.transform = transforms.Compose([
            transforms.Resize((224, 224)),
            transforms.ToTensor(),
            transforms.Normalize(
                mean=[0.485, 0.456, 0.406],
                std=[0.229, 0.224, 0.225]
            )
        ])

    def predict(self, image_path):

        # Chargement de l'image
        image = Image.open(image_path).convert("RGB")

        # Transformation de l'image
        image_tensor = self.transform(image)
        image_tensor = image_tensor.unsqueeze(0).to(self.device)

        # Inférence
        with torch.inference_mode():

            outputs = self.model(image_tensor)

            probabilities = F.softmax(outputs, dim=1)[0]

            predicted_index = torch.argmax(probabilities).item()

        # Résultats
        prediction = self.class_names[predicted_index]

        normal_probability = probabilities[0].item()
        pneumonia_probability = probabilities[1].item()

        return {
            "model": "ViT",
            "prediction": prediction,
            "probability_normal": round(normal_probability, 4),
            "probability_pneumonia": round(pneumonia_probability, 4),
            "device": str(self.device)
        }
