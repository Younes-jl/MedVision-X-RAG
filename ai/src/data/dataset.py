
from pathlib import Path

from torch.utils.data import DataLoader
from torchvision import datasets

from src.data.transforms import train_transform, test_transform


def create_dataloaders(data_dir, batch_size=32):
    """
    Charge les datasets train, val et test.
    Structure attendue :
        data_dir/
            train/
                NORMAL/
                PNEUMONIA/
            val/
                NORMAL/
                PNEUMONIA/
            test/
                NORMAL/
                PNEUMONIA/
    """

    data_dir = Path(data_dir)

    train_dataset = datasets.ImageFolder(
        data_dir / "train",
        transform=train_transform
    )

    val_dataset = datasets.ImageFolder(
        data_dir / "val",
        transform=test_transform
    )

    test_dataset = datasets.ImageFolder(
        data_dir / "test",
        transform=test_transform
    )

    train_loader = DataLoader(
        train_dataset,
        batch_size=batch_size,
        shuffle=True
    )

    val_loader = DataLoader(
        val_dataset,
        batch_size=batch_size,
        shuffle=False
    )

    test_loader = DataLoader(
        test_dataset,
        batch_size=batch_size,
        shuffle=False
    )

    return train_loader, val_loader, test_loader
