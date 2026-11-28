import torch.nn as nn


class ChestXrayCNN(nn.Module):
    """Custom 4-block CNN for chest X-ray classification.

    Defaults to ``num_classes=1, dropout=0.5`` to stay compatible with
    existing BCE checkpoints (``artifacts/cnn/best_model.pth``), and supports
    ``num_classes=2`` for softmax/CrossEntropy training.
    """

    def __init__(self, num_classes: int = 1, dropout: float = 0.5):
        super().__init__()

        self.features = nn.Sequential(

            # Bloc 1
            nn.Conv2d(3, 32, kernel_size=3, padding=1),
            nn.BatchNorm2d(32),
            nn.ReLU(),
            nn.MaxPool2d(2),

            # Bloc 2
            nn.Conv2d(32, 64, kernel_size=3, padding=1),
            nn.BatchNorm2d(64),
            nn.ReLU(),
            nn.MaxPool2d(2),

            # Bloc 3
            nn.Conv2d(64, 128, kernel_size=3, padding=1),
            nn.BatchNorm2d(128),
            nn.ReLU(),
            nn.MaxPool2d(2),

            # Bloc 4
            nn.Conv2d(128, 256, kernel_size=3, padding=1),
            nn.BatchNorm2d(256),
            nn.ReLU(),
            nn.MaxPool2d(2)
        )

        self.classifier = nn.Sequential(
            nn.AdaptiveAvgPool2d((1, 1)),
            nn.Flatten(),
            nn.Dropout(dropout),
            nn.Linear(256, num_classes)
        )

    def forward(self, x):
        x = self.features(x)
        x = self.classifier(x)
        return x


class SimpleCNN(ChestXrayCNN):
    """Two-class CNN baseline aligned with MedVision AI evaluation specs."""

    def __init__(self, num_classes: int = 2, dropout: float = 0.3):
        super().__init__(num_classes=num_classes, dropout=dropout)
