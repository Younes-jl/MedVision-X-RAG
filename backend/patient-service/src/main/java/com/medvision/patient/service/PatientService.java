package com.medvision.patient.service;

import com.medvision.patient.dto.PatientRequest;
import com.medvision.patient.dto.PatientResponse;
import com.medvision.patient.entity.Patient;
import com.medvision.patient.exception.PatientNotFoundException;
import com.medvision.patient.mapper.PatientMapper;
import com.medvision.patient.repository.PatientRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@Service
public class PatientService {

    private final PatientRepository repository;
    private final PatientMapper mapper;

    public PatientService(PatientRepository repository, PatientMapper mapper) {
        this.repository = repository;
        this.mapper = mapper;
    }

    @Transactional
    public PatientResponse create(PatientRequest request) {
        Patient patient = mapper.toEntity(request);
        patient.setPatientCode(generateUniqueCode());
        return mapper.toResponse(repository.save(patient));
    }

    @Transactional(readOnly = true)
    public List<PatientResponse> findAll(String query, boolean includeArchived) {
        List<Patient> patients;
        if (query == null || query.isBlank()) {
            patients = includeArchived
                    ? repository.findAllByOrderByCreatedAtDescIdDesc()
                    : repository.findByArchivedFalseOrderByCreatedAtDescIdDesc();
        } else {
            String pattern = "%" + query.trim().toLowerCase(Locale.ROOT) + "%";
            patients = repository.searchByPattern(pattern, includeArchived);
        }
        return patients.stream().map(mapper::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public PatientResponse findById(Long id) {
        return repository.findById(id)
                .map(mapper::toResponse)
                .orElseThrow(() -> new PatientNotFoundException(id));
    }

    @Transactional(readOnly = true)
    public PatientResponse findByCode(String patientCode) {
        return repository.findByPatientCode(patientCode.trim().toUpperCase(Locale.ROOT))
                .map(mapper::toResponse)
                .orElseThrow(() -> new PatientNotFoundException(patientCode));
    }

    @Transactional
    public PatientResponse update(Long id, PatientRequest request) {
        Patient existing = repository.findById(id)
                .orElseThrow(() -> new PatientNotFoundException(id));
        mapper.applyRequest(existing, request);
        return mapper.toResponse(repository.save(existing));
    }

    @Transactional
    public PatientResponse setArchived(Long id, boolean archived) {
        Patient existing = repository.findById(id)
                .orElseThrow(() -> new PatientNotFoundException(id));
        existing.setArchived(archived);
        return mapper.toResponse(repository.save(existing));
    }

    @Transactional(readOnly = true)
    public Map<String, Long> countStats() {
        long total = repository.count();
        long active = repository.countByArchivedFalse();
        return Map.of(
                "total", total,
                "active", active,
                "archived", total - active
        );
    }

    private String generateUniqueCode() {
        String candidate;
        do {
            candidate = "P-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);
        } while (repository.existsByPatientCode(candidate));
        return candidate;
    }
}
