package com.medvision.exam.mapper;

import com.medvision.exam.dto.ExamResponse;
import com.medvision.exam.dto.ImageResponse;
import com.medvision.exam.entity.MedicalExam;
import com.medvision.exam.entity.MedicalImage;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class ExamMapper {

    public ImageResponse toImageResponse(MedicalImage image) {
        return new ImageResponse(
                image.getId(),
                image.getExam().getId(),
                image.getOriginalFilename(),
                image.getContentType(),
                image.getFileSize(),
                image.getWidth(),
                image.getHeight(),
                "/api/exams/images/" + image.getId() + "/content",
                image.getUploadedAt()
        );
    }

    public ExamResponse toExamResponse(MedicalExam exam) {
        List<ImageResponse> imageDtos = exam.getImages()
                .stream()
                .map(this::toImageResponse)
                .toList();
        Long latestImageId = imageDtos.isEmpty() ? null : imageDtos.get(0).id();
        return new ExamResponse(
                exam.getId(),
                exam.getPatientId(),
                exam.getExamDate(),
                exam.getModality(),
                exam.getClinicalNotes(),
                exam.getStatus(),
                exam.getCreatedBy(),
                latestImageId,
                imageDtos,
                exam.getCreatedAt(),
                exam.getUpdatedAt()
        );
    }
}
