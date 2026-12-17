package com.medvision.notification;

import com.medvision.notification.dto.AnalysisCompletedEvent;
import com.medvision.notification.dto.PatientAccountCreatedEvent;
import com.medvision.notification.service.NotificationListener;
import com.medvision.notification.service.NotificationLogService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.support.converter.MessageConverter;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mail.MailSendException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.charset.StandardCharsets;
import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class NotificationListenerTest {

    @Autowired
    private NotificationListener listener;

    @Autowired
    private NotificationLogService logService;

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private MessageConverter messageConverter;

    @MockitoBean
    private JavaMailSender mailSender;

    @BeforeEach
    void clearLogs() {
        logService.clear();
    }

    @Test
    void pneumoniaEventSendsPriorityAlertAndLogsSent() throws Exception {
        doNothing().when(mailSender).send(any(SimpleMailMessage.class));

        listener.onAnalysisCompleted(new AnalysisCompletedEvent(
                42L, 10L, 1L, "P-99887766", "Amine Benali",
                "PNEUMONIA", 0.945, "resnet18", "lower-right", "", Instant.now()
        ));

        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(captor.capture());

        SimpleMailMessage sent = captor.getValue();
        assertThat(sent.getTo()).containsExactly("radiology@medvision.local");
        assertThat(sent.getSubject()).contains("[ALERTE PRIORITAIRE]").contains("PNEUMONIA");
        assertThat(sent.getText()).contains("94.50 %").contains("lower-right");

        mockMvc.perform(get("/api/notifications"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].resultId").value(42))
                .andExpect(jsonPath("$[0].status").value("SENT"));
    }

    @Test
    void mailFailureIsRecordedGracefullyWithoutThrowing() throws Exception {
        doThrow(new MailSendException("SMTP down")).when(mailSender).send(any(SimpleMailMessage.class));

        listener.onAnalysisCompleted(new AnalysisCompletedEvent(
                43L, 11L, 2L, "P-11223344", "Salma Idrissi",
                "NORMAL", 0.99, "resnet18", "center", "doc@hospital.local", Instant.now()
        ));

        mockMvc.perform(get("/api/notifications"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].recipient").value("doc@hospital.local"))
                .andExpect(jsonPath("$[0].status").value("FAILED"));
    }

    @Test
    void rabbitMessageConverterIgnoresForeignProducerTypeIdHeader() throws Exception {
        String json = """
                {
                  "resultId": 99,
                  "examId": 12,
                  "patientId": 3,
                  "patientCode": "P-55667788",
                  "patientName": "Karim Fassi",
                  "prediction": "PNEUMONIA",
                  "confidence": 0.91,
                  "modelName": "resnet18",
                  "heatmapRegion": "upper-left",
                  "recipientEmail": "doc@medvision.local",
                  "timestamp": "2026-11-28T22:00:00Z"
                }
                """;
        MessageProperties props = new MessageProperties();
        props.setContentType(MessageProperties.CONTENT_TYPE_JSON);
        props.setHeader("__TypeId__", "com.medvision.analysis.dto.AnalysisCompletedEvent");
        props.setInferredArgumentType(AnalysisCompletedEvent.class);

        Object converted = messageConverter.fromMessage(new Message(json.getBytes(StandardCharsets.UTF_8), props));
        assertThat(converted).isInstanceOf(AnalysisCompletedEvent.class);
        AnalysisCompletedEvent event = (AnalysisCompletedEvent) converted;
        assertThat(event.resultId()).isEqualTo(99L);
        assertThat(event.prediction()).isEqualTo("PNEUMONIA");
    }

    @Test
    void publishedReportEventSendsPatientClinicalReportEmail() {
        doNothing().when(mailSender).send(any(SimpleMailMessage.class));

        listener.onAnalysisCompleted(new AnalysisCompletedEvent(
                77L, 15L, 5L, "P-55556666", "Omar Berrada",
                "NORMAL", 0.96, "resnet18", "globale",
                "omar@medvision.local", "REPORT_PUBLISHED",
                "Radiographie satisfaisante sans anomalie évolutive.", Instant.now()
        ));

        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(captor.capture());

        SimpleMailMessage sent = captor.getValue();
        assertThat(sent.getTo()).containsExactly("omar@medvision.local");
        assertThat(sent.getSubject()).contains("Votre compte-rendu d'analyse #77 est disponible");
        assertThat(sent.getText()).contains("Radiographie satisfaisante sans anomalie évolutive.");
    }

    @Test
    void patientAccountCreatedEventSendsCredentialsToPatientEmail() throws Exception {
        doNothing().when(mailSender).send(any(SimpleMailMessage.class));

        listener.onPatientAccountCreated(new PatientAccountCreatedEvent(
                15L, 42L, "patient.karim", "TempPass123",
                "Karim Idrissi", "karim@exemple.fr", Instant.now()
        ));

        ArgumentCaptor<SimpleMailMessage> captor = ArgumentCaptor.forClass(SimpleMailMessage.class);
        verify(mailSender).send(captor.capture());

        SimpleMailMessage sent = captor.getValue();
        assertThat(sent.getTo()).containsExactly("karim@exemple.fr");
        assertThat(sent.getSubject()).contains("identifiants");
        assertThat(sent.getText())
                .contains("Karim Idrissi")
                .contains("patient.karim")
                .contains("TempPass123")
                .contains("karim@exemple.fr");

        mockMvc.perform(get("/api/notifications"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].recipient").value("karim@exemple.fr"))
                .andExpect(jsonPath("$[0].prediction").value("PATIENT_ACCOUNT_CREATED"))
                .andExpect(jsonPath("$[0].status").value("SENT"));
    }
}
