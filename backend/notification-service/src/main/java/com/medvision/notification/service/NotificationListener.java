package com.medvision.notification.service;

import com.medvision.notification.dto.AnalysisCompletedEvent;
import com.medvision.notification.dto.NotificationRecord;
import com.medvision.notification.dto.PatientAccountCreatedEvent;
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

        boolean isPublishedReport = "REPORT_PUBLISHED".equalsIgnoreCase(event.eventType());
        boolean highPriority = "PNEUMONIA".equalsIgnoreCase(event.prediction());

        String subject;
        if (isPublishedReport) {
            subject = String.format(Locale.ROOT,
                    "[MedVision] Votre compte-rendu d'analyse #%d est disponible (%s)",
                    event.resultId(),
                    event.patientCode() != null ? event.patientCode() : "#" + event.patientId());
        } else {
            subject = String.format(Locale.ROOT, "%s[MedVision AI] Résultat #%d — Patient %s : %s",
                    highPriority ? "[ALERTE PRIORITAIRE] " : "",
                    event.resultId(),
                    event.patientCode() != null ? event.patientCode() : "#" + event.patientId(),
                    event.prediction());
        }

        String body = isPublishedReport ? buildPublishedReportBody(event) : buildEmailBody(event);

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

    @RabbitListener(queues = "${app.rabbitmq.patient-account-queue:medvision.patient-account.queue}")
    public void onPatientAccountCreated(PatientAccountCreatedEvent event) {
        if (event.email() == null || event.email().isBlank()) {
            log.warn("Email manquant pour l'envoi des identifiants du compte patient {}", event.username());
            return;
        }

        String recipient = event.email().trim();
        String subject = "[MedVision] Vos identifiants d'accès à l'Espace Patient";
        String body = buildPatientCredentialsBody(event);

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
            log.warn("Échec d'envoi des identifiants par email vers {} pour le patient {} : {}",
                    recipient, event.username(), ex.getMessage());
        }

        logService.record(new NotificationRecord(
                null,
                null,
                recipient,
                subject,
                "PATIENT_ACCOUNT_CREATED",
                deliveryStatus,
                Instant.now()
        ));
    }

    private String buildPatientCredentialsBody(PatientAccountCreatedEvent event) {
        String name = (event.fullName() != null && !event.fullName().isBlank())
                ? event.fullName().trim()
                : "Patient";
        return String.format(Locale.ROOT,
                """
                Bonjour %s,

                Votre médecin a créé votre compte d'accès à l'Espace Patient MedVision.
                Voici vos identifiants de connexion :

                - Identifiant : %s
                - Mot de passe provisoire : %s
                - Email associé : %s

                Vous pouvez dès maintenant vous connecter à votre Espace Patient pour consulter vos examens et comptes-rendus médicaux.
                Par mesure de sécurité, conservez ces identifiants de manière confidentielle.

                Prototype académique de recherche (EMSI) — ne remplace pas une consultation physique.
                """,
                name,
                event.username(),
                event.password(),
                event.email().trim()
        );
    }

    private String buildPublishedReportBody(AnalysisCompletedEvent event) {
        String comment = (event.doctorComment() != null && !event.doctorComment().isBlank())
                ? event.doctorComment()
                : "Validé par le médecin référent.";
        return String.format(Locale.ROOT,
                """
                Bonjour %s,

                Votre compte-rendu d'imagerie thoracique (Résultat #%d · Examen #%d) a été validé et publié par votre médecin sur votre Espace Patient MedVision.

                - Dossier Patient : %s
                - Résultat IA     : %s (Confiance : %.2f %%)
                - Zone analysée   : %s
                - Conclusion médicale : %s
                - Date de publication : %s

                Vous pouvez consulter le rapport détaillé et télécharger le PDF officiel depuis votre Espace Patient.

                Prototype académique de recherche (EMSI) — ne remplace pas une consultation physique.
                """,
                event.patientName() != null ? event.patientName() : "Patient",
                event.resultId(),
                event.examId(),
                event.patientCode() != null ? event.patientCode() : "#" + event.patientId(),
                event.prediction(),
                event.confidence() * 100.0,
                (event.heatmapRegion() != null && !event.heatmapRegion().isBlank()) ? event.heatmapRegion() : "Globale",
                comment,
                event.timestamp() != null ? event.timestamp() : Instant.now()
        );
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
