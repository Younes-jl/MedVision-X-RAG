package com.medvision.patient.repository;

import com.medvision.patient.entity.Patient;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PatientRepository extends JpaRepository<Patient, Long> {

    Optional<Patient> findByPatientCode(String patientCode);

    boolean existsByPatientCode(String patientCode);

    long countByArchivedFalse();

    List<Patient> findByArchivedFalseOrderByCreatedAtDescIdDesc();

    List<Patient> findAllByOrderByCreatedAtDescIdDesc();

    @Query("""
            SELECT p FROM Patient p
            WHERE (:includeArchived = true OR p.archived = false)
              AND (LOWER(p.firstName) LIKE :pattern
                   OR LOWER(p.lastName) LIKE :pattern
                   OR LOWER(p.patientCode) LIKE :pattern)
            ORDER BY p.createdAt DESC, p.id DESC
            """)
    List<Patient> searchByPattern(@Param("pattern") String pattern,
                                  @Param("includeArchived") boolean includeArchived);
}
