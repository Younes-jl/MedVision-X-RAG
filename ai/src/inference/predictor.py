
import torch

from PIL import Image
from src.models.cnn import ChestXrayCNN
from src.data.transforms import test_transform


class CNNPredictor:

    def __init__(self, model_path, threshold=0.5):

        self.device = torch.device(
            "cuda" if torch.cuda.is_available() else "cpu"
        )

        self.model = ChestXrayCNN().to(self.device)

        checkpoint = torch.load(
            model_path,
            map_location=self.device,
            weights_only=True
        )

        state_dict = checkpoint["model_state_dict"]

        self.model.load_state_dict(state_dict)
        self.model.eval()

        self.threshold = threshold

        print(f"CNN chargé sur : {self.device}")

    def predict_image(self, image_path):

        # Charger l'image en RGB
        image = Image.open(image_path).convert("RGB")

        # Appliquer le même prétraitement que pendant le test
        image_tensor = test_transform(image)

        # Ajouter la dimension batch
        image_tensor = image_tensor.unsqueeze(0)

        # Envoyer au modèle
        image_tensor = image_tensor.to(self.device)

        # Prédiction
        with torch.inference_mode():

            output = self.model(image_tensor)

            probability = torch.sigmoid(output)[0, 0].item()

        prediction = (
            "PNEUMONIA"
            if probability >= self.threshold
            else "NORMAL"
        )

        return {
            "model": "CNN",
            "prediction": prediction,
            "probability_pneumonia": float(probability),
            "threshold": self.threshold
        }
