package com.medvision.exam.repository;

import com.medvision.exam.entity.MedicalExam;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface MedicalExamRepository extends JpaRepository<MedicalExam, Long> {

    @EntityGraph(attributePaths = "images")
    Optional<MedicalExam> findById(Long id);

    @EntityGraph(attributePaths = "images")
    List<MedicalExam> findByPatientIdOrderByCreatedAtDescIdDesc(Long patientId);

    @EntityGraph(attributePaths = "images")
    List<MedicalExam> findAllByOrderByCreatedAtDescIdDesc();
}
