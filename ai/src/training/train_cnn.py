
import torch
import torch.nn as nn
import torch.optim as optim

from pathlib import Path
from src.models.cnn import ChestXrayCNN
from src.data.dataset import create_dataloaders


def train_model(data_dir, epochs=15, batch_size=32, learning_rate=0.001):

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Device: {device}")

    train_loader, val_loader, _ = create_dataloaders(
        data_dir=data_dir,
        batch_size=batch_size
    )

    model = ChestXrayCNN().to(device)

    criterion = nn.BCEWithLogitsLoss()
    optimizer = optim.Adam(model.parameters(), lr=learning_rate)

    best_val_loss = float("inf")

    output_dir = Path("artifacts/cnn")
    output_dir.mkdir(parents=True, exist_ok=True)

    for epoch in range(epochs):

        # Entraînement
        model.train()
        train_loss = 0.0

        for images, labels in train_loader:
            images = images.to(device)
            labels = labels.float().unsqueeze(1).to(device)

            optimizer.zero_grad()

            outputs = model(images)
            loss = criterion(outputs, labels)

            loss.backward()
            optimizer.step()

            train_loss += loss.item()

        train_loss /= len(train_loader)

        # Validation
        model.eval()
        val_loss = 0.0

        with torch.no_grad():
            for images, labels in val_loader:
                images = images.to(device)
                labels = labels.float().unsqueeze(1).to(device)

                outputs = model(images)
                loss = criterion(outputs, labels)

                val_loss += loss.item()

        val_loss /= len(val_loader)

        print(
            f"Epoch [{epoch + 1}/{epochs}] "
            f"Train Loss: {train_loss:.4f} "
            f"Val Loss: {val_loss:.4f}"
        )

        # Sauvegarder le meilleur modèle
        if val_loss < best_val_loss:
            best_val_loss = val_loss

            torch.save(
                {
                    "model_state_dict": model.state_dict(),
                    "best_val_loss": best_val_loss,
                    "epoch": epoch + 1
                },
                output_dir / "best_model.pth"
            )

    print("Entraînement terminé.")
    print(f"Meilleur modèle sauvegardé : {output_dir / 'best_model.pth'}")


if __name__ == "__main__":

    DATA_DIR = "datasets/processed"

    train_model(
        data_dir=DATA_DIR,
        epochs=15,
        batch_size=32,
        learning_rate=0.001
    )
