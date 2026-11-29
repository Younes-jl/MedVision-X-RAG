package com.medvision.patient.controller;

import com.medvision.patient.dto.MedicalNoteRequest;
import com.medvision.patient.dto.MedicalNoteResponse;
import com.medvision.patient.dto.MedicalRecordRequest;
import com.medvision.patient.dto.MedicalRecordResponse;
import com.medvision.patient.dto.PatientRequest;
import com.medvision.patient.dto.PatientResponse;
import com.medvision.patient.service.MedicalRecordService;
import com.medvision.patient.service.PatientService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/patients")
public class PatientController {

    private final PatientService service;
    private final MedicalRecordService medicalRecordService;
    private final String serverPort;

    public PatientController(PatientService service,
                             MedicalRecordService medicalRecordService,
                             @Value("${server.port:8082}") String serverPort) {
        this.service = service;
        this.medicalRecordService = medicalRecordService;
        this.serverPort = serverPort;
    }

    @PostMapping
    public ResponseEntity<PatientResponse> create(@Valid @RequestBody PatientRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(request));
    }

    @GetMapping
    public ResponseEntity<List<PatientResponse>> findAll(
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "false") boolean includeArchived) {
        return ResponseEntity.ok(service.findAll(q, includeArchived));
    }

    @GetMapping("/{id}")
    public ResponseEntity<PatientResponse> findById(@PathVariable Long id) {
        return ResponseEntity.ok(service.findById(id));
    }

    @GetMapping("/code/{patientCode}")
    public ResponseEntity<PatientResponse> findByCode(@PathVariable String patientCode) {
        return ResponseEntity.ok(service.findByCode(patientCode));
    }

    @GetMapping("/count")
    public ResponseEntity<Map<String, Long>> count() {
        return ResponseEntity.ok(service.countStats());
    }

    @GetMapping("/instance")
    public ResponseEntity<Map<String, String>> instance() {
        return ResponseEntity.ok(Map.of(
                "service", "patient-service",
                "port", serverPort
        ));
    }

    @PutMapping("/{id}")
    public ResponseEntity<PatientResponse> update(@PathVariable Long id,
                                                  @Valid @RequestBody PatientRequest request) {
        return ResponseEntity.ok(service.update(id, request));
    }

    @PatchMapping("/{id}/archive")
    public ResponseEntity<PatientResponse> archive(@PathVariable Long id,
                                                   @RequestParam(defaultValue = "true") boolean archived) {
        return ResponseEntity.ok(service.setArchived(id, archived));
    }

    @GetMapping("/{id}/medical-record")
    public ResponseEntity<MedicalRecordResponse> getMedicalRecord(@PathVariable Long id) {
        return ResponseEntity.ok(medicalRecordService.getMedicalRecord(id));
    }

    @PutMapping("/{id}/medical-record")
    public ResponseEntity<MedicalRecordResponse> upsertMedicalRecord(
            @PathVariable Long id,
            @Valid @RequestBody MedicalRecordRequest request) {
        return ResponseEntity.ok(medicalRecordService.upsertMedicalRecord(id, request));
    }

    @PostMapping("/{id}/notes")
    public ResponseEntity<MedicalNoteResponse> addMedicalNote(
            @PathVariable Long id,
            @Valid @RequestBody MedicalNoteRequest request,
            @RequestHeader(value = "X-Auth-Username", required = false) String username,
            @RequestHeader(value = "X-Auth-Role", required = false) String role) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(medicalRecordService.addNote(id, request, username, role));
    }
}
