package com.medvision.analysis.client;

import com.medvision.analysis.dto.ExamSummaryDto;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;

@FeignClient(name = "exam-service", path = "/api/exams")
public interface ExamClient {

    @GetMapping("/{id}")
    ExamSummaryDto getExamById(@PathVariable("id") Long id);

    @GetMapping("/count")
    java.util.Map<String, Long> getExamCount();

    @GetMapping("/images/{imageId}/content")
    byte[] getImageBytes(@PathVariable("imageId") Long imageId);

    @PatchMapping("/{id}/status")
    ExamSummaryDto updateStatus(@PathVariable("id") Long id, @RequestParam("status") String status);
}
