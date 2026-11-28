package com.medvision.notification.service;

import com.medvision.notification.dto.AnalysisCompletedEvent;
import com.medvision.notification.dto.NotificationRecord;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Locale;

@Service
public class NotificationListener {

    private static final Logger log = LoggerFactory.getLogger(NotificationListener.class);

    private final JavaMailSender mailSender;
    private final NotificationLogService logService;
    private final String fromAddress;
    private final String defaultRecipient;

    public NotificationListener(JavaMailSender mailSender,
                                NotificationLogService logService,
                                @Value("${app.mail.from:noreply@medvision.local}") String fromAddress,
                                @Value("${app.mail.default-recipient:radiology@medvision.local}") String defaultRecipient) {
        this.mailSender = mailSender;
        this.logService = logService;
        this.fromAddress = fromAddress;
        this.defaultRecipient = defaultRecipient;
    }

    @RabbitListener(queues = "${app.rabbitmq.queue:medvision.notifications.queue}")
    public void onAnalysisCompleted(AnalysisCompletedEvent event) {
        String recipient = (event.recipientEmail() == null || event.recipientEmail().isBlank())
                ? defaultRecipient
                : event.recipientEmail().trim();

        boolean highPriority = "PNEUMONIA".equalsIgnoreCase(event.prediction());
        String subject = String.format(Locale.ROOT, "%s[MedVision AI] Résultat #%d — Patient %s : %s",
                highPriority ? "[ALERTE PRIORITAIRE] " : "",
                event.resultId(),
                event.patientCode() != null ? event.patientCode() : "#" + event.patientId(),
                event.prediction());

        String body = buildEmailBody(event);

        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(fromAddress);
        message.setTo(recipient);
        message.setSubject(subject);
        message.setText(body);

        String deliveryStatus = "SENT";
        try {
            mailSender.send(message);
        } catch (MailException ex) {
            deliveryStatus = "FAILED";
            log.warn("Échec d'envoi email vers {} pour résultat {} : {}", recipient, event.resultId(), ex.getMessage());
        }

        logService.record(new NotificationRecord(
                event.resultId(),
                event.examId(),
                recipient,
                subject,
                event.prediction(),
                deliveryStatus,
                Instant.now()
        ));
    }

    private String buildEmailBody(AnalysisCompletedEvent event) {
        return String.format(Locale.ROOT,
                """
                Analyse IA terminée (Prototype académique — ne constitue pas un diagnostic médical)

                - Résultat ID   : #%d (Examen #%d)
                - Patient       : %s (%s)
                - Prédiction    : %s
                - Confiance     : %.2f %%
                - Modèle        : %s
                - Zone Grad-CAM : %s
                - Horodatage    : %s
                """,
                event.resultId(),
                event.examId(),
                event.patientName() != null ? event.patientName() : "N/A",
                event.patientCode() != null ? event.patientCode() : "N/A",
                event.prediction(),
                event.confidence() * 100.0,
                event.modelName() != null ? event.modelName() : "resnet18",
                (event.heatmapRegion() != null && !event.heatmapRegion().isBlank()) ? event.heatmapRegion() : "N/A",
                event.timestamp() != null ? event.timestamp() : Instant.now()
        );
    }
}
