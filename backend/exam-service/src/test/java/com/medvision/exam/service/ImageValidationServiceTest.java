package com.medvision.exam.service;

import com.medvision.exam.exception.InvalidImageException;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ImageValidationServiceTest {

    private final ImageValidationService validator = new ImageValidationService();

    @Test
    void acceptsValidPngImage() throws IOException {
        byte[] pngBytes = createTestPng(64, 64);
        MockMultipartFile file = new MockMultipartFile("file", "chest.png", "image/png", pngBytes);

        ImageValidationService.ValidatedImage validated = validator.validate(file);

        assertThat(validated.extension()).isEqualTo("png");
        assertThat(validated.width()).isEqualTo(64);
        assertThat(validated.height()).isEqualTo(64);
        assertThat(validated.contentType()).isEqualTo("image/png");
    }

    @Test
    void rejectsSpoofedExtensionWithWrongMagicBytes() {
        MockMultipartFile fakePng = new MockMultipartFile(
                "file",
                "malware.png",
                "image/png",
                "THIS IS NOT A PNG FILE".getBytes(StandardCharsets.UTF_8)
        );

        assertThatThrownBy(() -> validator.validate(fakePng))
                .isInstanceOf(InvalidImageException.class)
                .hasMessageContaining("magic bytes");
    }

    @Test
    void rejectsDisallowedExtension() {
        MockMultipartFile script = new MockMultipartFile(
                "file",
                "payload.sh",
                "image/png",
                new byte[]{1, 2, 3}
        );

        assertThatThrownBy(() -> validator.validate(script))
                .isInstanceOf(InvalidImageException.class)
                .hasMessageContaining("Extension");
    }

    private byte[] createTestPng(int width, int height) throws IOException {
        BufferedImage img = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        ImageIO.write(img, "png", out);
        return out.toByteArray();
    }
}
