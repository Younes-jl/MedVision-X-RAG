package com.medvision.analysis.repository;

import com.medvision.analysis.entity.AIResult;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AIResultRepository extends JpaRepository<AIResult, Long> {

    List<AIResult> findAllByOrderByCreatedAtDescIdDesc();

    List<AIResult> findByPatientIdOrderByCreatedAtDescIdDesc(Long patientId);

    List<AIResult> findTop10ByOrderByCreatedAtDescIdDesc();

    long countByPrediction(String prediction);
}
