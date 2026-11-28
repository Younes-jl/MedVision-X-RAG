package com.medvision.exam.service;

import com.medvision.exam.exception.InvalidImageException;
import org.springframework.stereotype.Component;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Set;

@Component
public class ImageValidationService {

    private static final long MAX_FILE_SIZE_BYTES = 10L * 1024 * 1024;
    private static final int MAX_DIMENSION = 10000;
    private static final Set<String> ALLOWED_EXTENSIONS = Set.of("png", "jpg", "jpeg");
    private static final Set<String> ALLOWED_MIME_TYPES = Set.of("image/png", "image/jpeg", "image/jpg");
    private static final byte[] PNG_MAGIC = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};

    public record ValidatedImage(
            byte[] bytes,
            String originalFilename,
            String extension,
            String contentType,
            int width,
            int height
    ) {
    }

    public ValidatedImage validate(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new InvalidImageException("Aucun fichier image fourni");
        }
        if (file.getSize() > MAX_FILE_SIZE_BYTES) {
            throw new InvalidImageException("Taille maximale dépassée (10 Mo)");
        }

        String rawName = file.getOriginalFilename();
        String safeName = rawName == null ? "" : Path.of(rawName).getFileName().toString().trim();
        String ext = extractExtension(safeName);
        if (!ALLOWED_EXTENSIONS.contains(ext)) {
            throw new InvalidImageException("Extension non autorisée (PNG ou JPEG uniquement)");
        }

        String mimeType = file.getContentType() == null ? "" : file.getContentType().toLowerCase(Locale.ROOT).trim();
        if (!ALLOWED_MIME_TYPES.contains(mimeType)) {
            throw new InvalidImageException("Type MIME invalide : " + mimeType);
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException ex) {
            throw new InvalidImageException("Impossible de lire le fichier uploadé");
        }

        if (!matchesMagicBytes(bytes, ext)) {
            throw new InvalidImageException("Signature binaire (magic bytes) invalide pour le format " + ext);
        }

        BufferedImage decoded;
        try {
            decoded = ImageIO.read(new ByteArrayInputStream(bytes));
        } catch (IOException ex) {
            throw new InvalidImageException("Contenu d'image corrompu ou illisible");
        }

        if (decoded == null || decoded.getWidth() <= 0 || decoded.getHeight() <= 0
                || decoded.getWidth() > MAX_DIMENSION || decoded.getHeight() > MAX_DIMENSION) {
            throw new InvalidImageException("Dimensions d'image invalides");
        }

        String normalizedMime = "png".equals(ext) ? "image/png" : "image/jpeg";
        return new ValidatedImage(bytes, safeName, ext, normalizedMime, decoded.getWidth(), decoded.getHeight());
    }

    private String extractExtension(String filename) {
        int idx = filename.lastIndexOf('.');
        if (idx < 0 || idx == filename.length() - 1) {
            return "";
        }
        return filename.substring(idx + 1).toLowerCase(Locale.ROOT);
    }

    private boolean matchesMagicBytes(byte[] bytes, String ext) {
        if ("png".equals(ext)) {
            if (bytes.length < PNG_MAGIC.length) {
                return false;
            }
            for (int i = 0; i < PNG_MAGIC.length; i++) {
                if (bytes[i] != PNG_MAGIC[i]) {
                    return false;
                }
            }
            return true;
        }
        return bytes.length >= 3
                && (bytes[0] & 0xFF) == 0xFF
                && (bytes[1] & 0xFF) == 0xD8
                && (bytes[2] & 0xFF) == 0xFF;
    }
}
