package com.medvision.exam.service;

import com.medvision.exam.client.PatientLookupService;
import com.medvision.exam.dto.ExamRequest;
import com.medvision.exam.dto.ExamResponse;
import com.medvision.exam.dto.ImageResponse;
import com.medvision.exam.dto.PatientSummaryDto;
import com.medvision.exam.entity.ExamStatus;
import com.medvision.exam.entity.MedicalExam;
import com.medvision.exam.entity.MedicalImage;
import com.medvision.exam.exception.ExamNotFoundException;
import com.medvision.exam.exception.InvalidImageException;
import com.medvision.exam.exception.PatientArchivedException;
import com.medvision.exam.mapper.ExamMapper;
import com.medvision.exam.repository.MedicalExamRepository;
import com.medvision.exam.repository.MedicalImageRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.UUID;

@Service
public class ExamService {

    private final MedicalExamRepository examRepository;
    private final MedicalImageRepository imageRepository;
    private final PatientLookupService patientLookupService;
    private final ImageValidationService validationService;
    private final ExamMapper mapper;
    private final Path storageRoot;

    public ExamService(MedicalExamRepository examRepository,
                       MedicalImageRepository imageRepository,
                       PatientLookupService patientLookupService,
                       ImageValidationService validationService,
                       ExamMapper mapper,
                       @Value("${images.dir:./data/images}") String imagesDir) {
        this.examRepository = examRepository;
        this.imageRepository = imageRepository;
        this.patientLookupService = patientLookupService;
        this.validationService = validationService;
        this.mapper = mapper;
        this.storageRoot = Path.of(imagesDir).toAbsolutePath().normalize();
    }

    public ExamResponse create(ExamRequest request, String createdBy) {
        PatientSummaryDto patient = patientLookupService.verifyPatientExists(request.patientId());
        if (patient != null && patient.archived()) {
            throw new PatientArchivedException(request.patientId());
        }
        return persistExam(request, createdBy);
    }

    @Transactional
    protected ExamResponse persistExam(ExamRequest request, String createdBy) {
        MedicalExam exam = new MedicalExam();
        exam.setPatientId(request.patientId());
        exam.setExamDate(request.examDate());
        if (request.modality() != null && !request.modality().isBlank()) {
            exam.setModality(request.modality().trim());
        }
        exam.setClinicalNotes(request.clinicalNotes() == null ? null : request.clinicalNotes().trim());
        exam.setCreatedBy(createdBy);
        exam.setStatus(ExamStatus.PENDING_IMAGE);
        return mapper.toExamResponse(examRepository.save(exam));
    }

    @Transactional
    public void delete(Long id) {
        MedicalExam exam = examRepository.findById(id)
                .orElseThrow(() -> new ExamNotFoundException(id));

        for (MedicalImage image : exam.getImages()) {
            if (image.getStoragePath() != null && !image.getStoragePath().isBlank()) {
                try {
                    Files.deleteIfExists(Path.of(image.getStoragePath()));
                } catch (IOException ignored) {
                    // Best-effort file cleanup; DB removal still proceeds
                }
            }
        }
        examRepository.delete(exam);
    }

    @Transactional(readOnly = true)
    public List<ExamResponse> findAll(Long patientId) {
        List<MedicalExam> exams = patientId == null
                ? examRepository.findAllByOrderByCreatedAtDescIdDesc()
                : examRepository.findByPatientIdOrderByCreatedAtDescIdDesc(patientId);
        return exams.stream().map(mapper::toExamResponse).toList();
    }

    @Transactional(readOnly = true)
    public ExamResponse findById(Long id) {
        return examRepository.findById(id)
                .map(mapper::toExamResponse)
                .orElseThrow(() -> new ExamNotFoundException(id));
    }

    @Transactional
    public ImageResponse uploadImage(Long examId, MultipartFile file) {
        MedicalExam exam = examRepository.findById(examId)
                .orElseThrow(() -> new ExamNotFoundException(examId));

        ImageValidationService.ValidatedImage validated = validationService.validate(file);
        String storedFilename = UUID.randomUUID() + "." + validated.extension();
        Path targetPath = storageRoot.resolve(storedFilename).normalize();
        if (!targetPath.startsWith(storageRoot)) {
            throw new InvalidImageException("Chemin de stockage invalide");
        }

        try {
            Files.createDirectories(storageRoot);
            Files.write(targetPath, validated.bytes());
        } catch (IOException ex) {
            throw new IllegalStateException("Erreur lors de l'enregistrement de l'image sur disque", ex);
        }

        MedicalImage image = new MedicalImage();
        image.setExam(exam);
        image.setOriginalFilename(validated.originalFilename());
        image.setStoredFilename(storedFilename);
        image.setStoragePath(targetPath.toString());
        image.setContentType(validated.contentType());
        image.setFileSize(validated.bytes().length);
        image.setWidth(validated.width());
        image.setHeight(validated.height());

        MedicalImage savedImage = imageRepository.save(image);
        exam.getImages().add(0, savedImage);
        if (exam.getStatus() == ExamStatus.PENDING_IMAGE) {
            exam.setStatus(ExamStatus.READY_FOR_ANALYSIS);
            examRepository.save(exam);
        }
        return mapper.toImageResponse(savedImage);
    }

    @Transactional(readOnly = true)
    public List<ImageResponse> findImagesByExam(Long examId) {
        if (!examRepository.existsById(examId)) {
            throw new ExamNotFoundException(examId);
        }
        return imageRepository.findByExamIdOrderByUploadedAtDescIdDesc(examId)
                .stream()
                .map(mapper::toImageResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public ImagePayload loadImageContent(Long imageId) {
        MedicalImage image = imageRepository.findById(imageId)
                .orElseThrow(() -> new InvalidImageException("Image introuvable : " + imageId));
        return readImageFromDisk(image);
    }

    @Transactional(readOnly = true)
    public ImagePayload loadLatestImageByExam(Long examId) {
        MedicalExam exam = examRepository.findById(examId)
                .orElseThrow(() -> new ExamNotFoundException(examId));
        if (exam.getImages().isEmpty()) {
            throw new InvalidImageException("Aucune radiographie associée à l'examen : " + examId);
        }
        return readImageFromDisk(exam.getImages().get(0));
    }

    @Transactional(readOnly = true)
    public long countExams() {
        return examRepository.count();
    }

    private ImagePayload readImageFromDisk(MedicalImage image) {
        Path path = Path.of(image.getStoragePath()).normalize();
        try {
            return new ImagePayload(Files.readAllBytes(path), image.getContentType(), image.getOriginalFilename());
        } catch (IOException ex) {
            throw new IllegalStateException("Impossible de lire le fichier image sur disque", ex);
        }
    }

    @Transactional
    public ExamResponse updateStatus(Long id, ExamStatus status) {
        MedicalExam exam = examRepository.findById(id)
                .orElseThrow(() -> new ExamNotFoundException(id));
        exam.setStatus(status);
        return mapper.toExamResponse(examRepository.save(exam));
    }

    public record ImagePayload(byte[] bytes, String contentType, String filename) {
    }
}
