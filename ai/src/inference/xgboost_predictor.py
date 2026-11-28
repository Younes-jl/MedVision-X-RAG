
import numpy as np
import xgboost as xgb

from PIL import Image
from skimage.feature import hog


class XGBoostPredictor:

    def __init__(self, model_path, threshold=0.79):

        self.model = xgb.XGBClassifier()
        self.model.load_model(model_path)

        self.threshold = threshold

    def extract_hog(self, image_path):

        # 1. Charger l'image en niveaux de gris
        image = Image.open(image_path).convert("L")

        # 2. Redimensionner
        image = image.resize((96, 96))

        # 3. Normaliser
        image = np.array(image, dtype=np.float32) / 255.0

        # 4. Extraire les caractéristiques HOG
        features = hog(
            image,
            orientations=9,
            pixels_per_cell=(8, 8),
            cells_per_block=(2, 2),
            block_norm="L2-Hys",
            feature_vector=True
        )

        return np.array([features], dtype=np.float32)

    def predict(self, image_path):

        # Extraire les caractéristiques
        features = self.extract_hog(image_path)

        # Prédire la probabilité de PNEUMONIA
        probability = self.model.predict_proba(features)[0][1]

        # Déterminer la classe
        prediction = (
            "PNEUMONIA"
            if probability >= self.threshold
            else "NORMAL"
        )

        return {
            "model": "XGBoost",
            "prediction": prediction,
            "probability_pneumonia": float(probability),
            "threshold": self.threshold
        }
