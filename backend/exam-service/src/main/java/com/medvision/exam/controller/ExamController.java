package com.medvision.exam.controller;

import com.medvision.exam.dto.ExamRequest;
import com.medvision.exam.dto.ExamResponse;
import com.medvision.exam.dto.ImageResponse;
import com.medvision.exam.entity.ExamStatus;
import com.medvision.exam.service.ExamService;
import jakarta.validation.Valid;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/exams")
public class ExamController {

    private final ExamService examService;

    public ExamController(ExamService examService) {
        this.examService = examService;
    }

    @PostMapping
    public ResponseEntity<ExamResponse> create(
            @Valid @RequestBody ExamRequest request,
            @RequestHeader(value = "X-Auth-Username", required = false) String username) {
        return ResponseEntity.status(HttpStatus.CREATED).body(examService.create(request, username));
    }

    @GetMapping
    public ResponseEntity<List<ExamResponse>> findAll(@RequestParam(required = false) Long patientId) {
        return ResponseEntity.ok(examService.findAll(patientId));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ExamResponse> findById(@PathVariable Long id) {
        return ResponseEntity.ok(examService.findById(id));
    }

    @PostMapping(value = "/{id}/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ImageResponse> uploadImage(@PathVariable Long id,
                                                     @RequestParam("file") MultipartFile file) {
        return ResponseEntity.status(HttpStatus.CREATED).body(examService.uploadImage(id, file));
    }

    @GetMapping("/{id}/images")
    public ResponseEntity<List<ImageResponse>> listImages(@PathVariable Long id) {
        return ResponseEntity.ok(examService.findImagesByExam(id));
    }

    @GetMapping("/count")
    public ResponseEntity<Map<String, Long>> count() {
        return ResponseEntity.ok(Map.of("total", examService.countExams()));
    }

    @GetMapping("/{id}/image")
    public ResponseEntity<byte[]> downloadLatestExamImage(@PathVariable Long id) {
        return toImageResponse(examService.loadLatestImageByExam(id));
    }

    @GetMapping("/images/{imageId}/content")
    public ResponseEntity<byte[]> downloadImage(@PathVariable Long imageId) {
        return toImageResponse(examService.loadImageContent(imageId));
    }

    private ResponseEntity<byte[]> toImageResponse(ExamService.ImagePayload payload) {
        String safeName = payload.filename().replaceAll("[\\r\\n\"]", "_");
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(payload.contentType()))
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.inline().filename(safeName, StandardCharsets.UTF_8).build().toString())
                .body(payload.bytes());
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<ExamResponse> updateStatus(@PathVariable Long id,
                                                     @RequestParam ExamStatus status) {
        return ResponseEntity.ok(examService.updateStatus(id, status));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        examService.delete(id);
        return ResponseEntity.noContent().build();
    }
}
