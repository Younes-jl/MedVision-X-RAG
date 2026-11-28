
import torch
import numpy as np

from pathlib import Path
from src.models.cnn import ChestXrayCNN
from src.data.dataset import create_dataloaders
from src.evaluation.metrics import print_evaluation


def evaluate_model(data_dir, model_path, batch_size=32, threshold=0.5):

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

    model = ChestXrayCNN().to(device)

    checkpoint = torch.load(
        model_path,
        map_location=device,
        weights_only=True
    )

    model.load_state_dict(checkpoint["model_state_dict"])
    model.eval()

    _, _, test_loader = create_dataloaders(
        data_dir=data_dir,
        batch_size=batch_size
    )

    y_true = []
    y_prob = []

    with torch.no_grad():

        for images, labels in test_loader:

            images = images.to(device)

            outputs = model(images)

            probabilities = torch.sigmoid(outputs)

            y_true.extend(labels.numpy().tolist())
            y_prob.extend(probabilities.cpu().numpy().flatten().tolist())

    y_true = np.array(y_true)
    y_prob = np.array(y_prob)

    y_pred = (y_prob >= threshold).astype(int)

    print_evaluation(y_true, y_pred, y_prob)


if __name__ == "__main__":

    evaluate_model(
        data_dir="datasets/processed",
        model_path="artifacts/cnn/best_model.pth",
        threshold=0.5
    )
