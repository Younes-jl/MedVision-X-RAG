
import torch
import torch.nn.functional as F
import numpy as np
import matplotlib.pyplot as plt

from PIL import Image

from src.models.cnn import ChestXrayCNN
from src.data.transforms import test_transform


class CNNGradCAM:

    def __init__(self, model_path):

        self.device = torch.device(
            "cuda" if torch.cuda.is_available() else "cpu"
        )

        # Charger le CNN
        self.model = ChestXrayCNN().to(self.device)

        checkpoint = torch.load(
            model_path,
            map_location=self.device,
            weights_only=True
        )

        self.model.load_state_dict(
            checkpoint["model_state_dict"]
        )

        self.model.eval()

        # Dernière activation ReLU du CNN
        self.target_layer = self.model.features[14]

        print(f"CNN chargé sur : {self.device}")

    def generate(self, image_path, output_path="gradcam_result.png"):

        # Charger l'image originale
        original_image = Image.open(
            image_path
        ).convert("RGB")

        # Prétraitement identique à celui du CNN
        image_tensor = test_transform(original_image)

        image_tensor = image_tensor.unsqueeze(0).to(self.device)

        activations = {}

        # Récupérer les activations de la couche ciblée
        def forward_hook(module, inputs, output):
            activations["value"] = output

        hook = self.target_layer.register_forward_hook(
            forward_hook
        )

        try:
            self.model.zero_grad(set_to_none=True)

            # Forward pass avec gradients activés
            logits = self.model(image_tensor)

            probability = torch.sigmoid(logits)[0, 0].item()

            prediction = (
                "PNEUMONIA"
                if probability >= 0.5
                else "NORMAL"
            )

            # Choisir la classe à expliquer
            if prediction == "PNEUMONIA":
                score = logits[0, 0]
            else:
                score = -logits[0, 0]

            feature_maps = activations["value"]

            # Calculer les gradients par rapport aux activations
            gradients = torch.autograd.grad(
                outputs=score,
                inputs=feature_maps
            )[0]

            # Moyenne des gradients sur les dimensions spatiales
            weights = gradients.mean(
                dim=(2, 3),
                keepdim=True
            )

            # Combinaison pondérée des feature maps
            cam = (weights * feature_maps).sum(dim=1)

            # Conserver uniquement les valeurs positives
            cam = F.relu(cam)

            # Redimensionner à 224 x 224
            cam = F.interpolate(
                cam.unsqueeze(1),
                size=(224, 224),
                mode="bilinear",
                align_corners=False
            )

            cam = cam[0, 0]

            # Normalisation entre 0 et 1
            cam = cam - cam.min()
            cam = cam / (cam.max() + 1e-8)

            heatmap = cam.detach().cpu().numpy()

        finally:
            hook.remove()

        # Préparer l'image originale
        original_image = original_image.resize((224, 224))

        original_array = np.array(original_image)

        # Transformer la heatmap en couleurs
        colored_heatmap = plt.colormaps["jet"](heatmap)[:, :, :3]

        colored_heatmap = (
            colored_heatmap * 255
        ).astype(np.uint8)

        heatmap_image = Image.fromarray(colored_heatmap)

        # Superposer la heatmap à l'image originale
        overlay = Image.blend(
            original_image,
            heatmap_image,
            alpha=0.4
        )

        # Sauvegarder le résultat
        overlay.save(output_path)

        return {
            "model": "CNN + Grad-CAM",
            "prediction": prediction,
            "probability_pneumonia": probability,
            "explained_class": prediction,
            "output_path": output_path
        }
