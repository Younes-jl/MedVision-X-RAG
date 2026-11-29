package com.medvision.patient.service;

import com.medvision.patient.dto.MedicalNoteRequest;
import com.medvision.patient.dto.MedicalNoteResponse;
import com.medvision.patient.dto.MedicalRecordRequest;
import com.medvision.patient.dto.MedicalRecordResponse;
import com.medvision.patient.entity.MedicalNote;
import com.medvision.patient.entity.MedicalRecord;
import com.medvision.patient.exception.PatientNotFoundException;
import com.medvision.patient.repository.MedicalNoteRepository;
import com.medvision.patient.repository.MedicalRecordRepository;
import com.medvision.patient.repository.PatientRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class MedicalRecordService {

    private final PatientRepository patientRepository;
    private final MedicalRecordRepository recordRepository;
    private final MedicalNoteRepository noteRepository;

    public MedicalRecordService(PatientRepository patientRepository,
                                MedicalRecordRepository recordRepository,
                                MedicalNoteRepository noteRepository) {
        this.patientRepository = patientRepository;
        this.recordRepository = recordRepository;
        this.noteRepository = noteRepository;
    }

    @Transactional(readOnly = true)
    public MedicalRecordResponse getMedicalRecord(Long patientId) {
        ensurePatientExists(patientId);
        MedicalRecord record = recordRepository.findByPatientId(patientId).orElse(null);
        List<MedicalNoteResponse> notes = noteRepository.findByPatientIdOrderByCreatedAtDescIdDesc(patientId)
                .stream()
                .map(this::toNoteResponse)
                .toList();

        return new MedicalRecordResponse(
                patientId,
                record != null ? record.getBloodGroup() : null,
                record != null ? record.getAllergies() : null,
                record != null ? record.getChronicConditions() : null,
                record != null ? record.getEmergencyContact() : null,
                record != null ? record.getUpdatedAt() : null,
                notes
        );
    }

    @Transactional
    public MedicalRecordResponse upsertMedicalRecord(Long patientId, MedicalRecordRequest request) {
        ensurePatientExists(patientId);
        MedicalRecord record = recordRepository.findByPatientId(patientId).orElseGet(() -> {
            MedicalRecord created = new MedicalRecord();
            created.setPatientId(patientId);
            return created;
        });

        record.setBloodGroup(trimOrNull(request.bloodGroup()));
        record.setAllergies(trimOrNull(request.allergies()));
        record.setChronicConditions(trimOrNull(request.chronicConditions()));
        record.setEmergencyContact(trimOrNull(request.emergencyContact()));
        recordRepository.save(record);

        return getMedicalRecord(patientId);
    }

    @Transactional
    public MedicalNoteResponse addNote(Long patientId, MedicalNoteRequest request, String authorName, String authorRole) {
        ensurePatientExists(patientId);
        MedicalNote note = new MedicalNote();
        note.setPatientId(patientId);
        note.setTitle(request.title().trim());
        note.setContent(request.content().trim());
        note.setAuthorName((authorName == null || authorName.isBlank()) ? "Médecin référent" : authorName.trim());
        note.setAuthorRole((authorRole == null || authorRole.isBlank()) ? "DOCTOR" : authorRole.trim());

        return toNoteResponse(noteRepository.save(note));
    }

    private void ensurePatientExists(Long patientId) {
        if (!patientRepository.existsById(patientId)) {
            throw new PatientNotFoundException(patientId);
        }
    }

    private MedicalNoteResponse toNoteResponse(MedicalNote n) {
        return new MedicalNoteResponse(
                n.getId(),
                n.getPatientId(),
                n.getTitle(),
                n.getContent(),
                n.getAuthorName(),
                n.getAuthorRole(),
                n.getCreatedAt()
        );
    }

    private String trimOrNull(String value) {
        return (value == null || value.isBlank()) ? null : value.trim();
    }
}
