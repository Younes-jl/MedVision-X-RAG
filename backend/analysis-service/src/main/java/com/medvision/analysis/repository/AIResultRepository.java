package com.medvision.analysis.repository;

import com.medvision.analysis.entity.AIResult;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AIResultRepository extends JpaRepository<AIResult, Long> {

    List<AIResult> findAllByOrderByCreatedAtDescIdDesc();

    List<AIResult> findByPatientIdOrderByCreatedAtDescIdDesc(Long patientId);

    List<AIResult> findByExamIdOrderByCreatedAtDescIdDesc(Long examId);

    Optional<AIResult> findFirstByExamIdAndStatusOrderByCreatedAtDescIdDesc(Long examId, String status);

    List<AIResult> findTop10ByOrderByCreatedAtDescIdDesc();

    long countByPrediction(String prediction);
}
