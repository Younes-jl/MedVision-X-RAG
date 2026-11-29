package com.medvision.patient.repository;

import com.medvision.patient.entity.MedicalNote;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MedicalNoteRepository extends JpaRepository<MedicalNote, Long> {
    List<MedicalNote> findByPatientIdOrderByCreatedAtDescIdDesc(Long patientId);
}
