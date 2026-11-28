package com.medvision.patient.service;

import com.medvision.patient.dto.PatientRequest;
import com.medvision.patient.dto.PatientResponse;
import com.medvision.patient.entity.Patient;
import com.medvision.patient.exception.PatientNotFoundException;
import com.medvision.patient.mapper.PatientMapper;
import com.medvision.patient.repository.PatientRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PatientServiceTest {

    @Mock
    private PatientRepository repository;

    private PatientService service;

    @BeforeEach
    void setUp() {
        service = new PatientService(repository, new PatientMapper());
    }

    @Test
    void createGeneratesUniqueCodeAndNormalizesGender() {
        when(repository.existsByPatientCode(anyString())).thenReturn(false);
        when(repository.save(any(Patient.class))).thenAnswer(invocation -> {
            Patient p = invocation.getArgument(0);
            p.setId(1L);
            p.setCreatedAt(Instant.now());
            p.setUpdatedAt(Instant.now());
            return p;
        });

        PatientResponse response = service.create(new PatientRequest("  Amine ", " Benali ", 1985, "male"));

        assertThat(response.id()).isEqualTo(1L);
        assertThat(response.patientCode()).matches("^P-[A-F0-9]{8}$");
        assertThat(response.firstName()).isEqualTo("Amine");
        assertThat(response.lastName()).isEqualTo("Benali");
        assertThat(response.gender()).isEqualTo("M");
        assertThat(response.archived()).isFalse();
    }

    @Test
    void setArchivedUpdatesFlag() {
        Patient existing = new Patient();
        existing.setId(10L);
        existing.setPatientCode("P-12345678");
        existing.setFirstName("Salma");
        existing.setLastName("Idrissi");
        existing.setBirthYear(1992);
        existing.setGender("F");
        existing.setArchived(false);

        when(repository.findById(10L)).thenReturn(Optional.of(existing));
        when(repository.save(any(Patient.class))).thenAnswer(invocation -> invocation.getArgument(0));

        PatientResponse archived = service.setArchived(10L, true);
        assertThat(archived.archived()).isTrue();
    }

    @Test
    void findByIdThrowsWhenMissing() {
        when(repository.findById(999L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.findById(999L))
                .isInstanceOf(PatientNotFoundException.class);
    }
}
