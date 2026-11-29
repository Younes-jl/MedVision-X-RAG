package com.medvision.analysis.service;

import com.lowagie.text.Document;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.FontFactory;
import com.lowagie.text.Image;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import com.medvision.analysis.dto.ExamSummaryDto;
import com.medvision.analysis.dto.PatientSummaryDto;
import com.medvision.analysis.dto.ResultDetailsResponse;
import com.medvision.analysis.dto.ResultResponse;
import org.springframework.stereotype.Service;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.Locale;

@Service
public class ReportPdfService {

    private static final DateTimeFormatter DATE_FMT =
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm").withZone(ZoneId.systemDefault());

    public byte[] generateReportPdf(ResultDetailsResponse details) {
        ResultResponse result = details.result();
        PatientSummaryDto patient = details.patient();
        ExamSummaryDto exam = details.exam();

        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            Document doc = new Document(PageSize.A4, 36, 36, 36, 36);
            PdfWriter.getInstance(doc, baos);
            doc.open();

            Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 18, new Color(30, 27, 75));
            Font subtitleFont = FontFactory.getFont(FontFactory.HELVETICA, 10, new Color(100, 116, 139));
            Font sectionFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 12, new Color(13, 148, 136));
            Font labelFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10, new Color(51, 65, 85));
            Font bodyFont = FontFactory.getFont(FontFactory.HELVETICA, 10, new Color(30, 41, 59));

            Paragraph header = new Paragraph("MEDVISION X-RAG — COMPTE-RENDU RADIOLOGIQUE IA", titleFont);
            header.setSpacingAfter(4f);
            doc.add(header);

            Paragraph meta = new Paragraph(
                    String.format(Locale.ROOT, "Rapport #%d · Généré le %s · Statut : %s",
                            result.id(),
                            DATE_FMT.format(result.createdAt() != null ? result.createdAt() : java.time.Instant.now()),
                            result.validationStatus() != null ? result.validationStatus() : "DRAFT"),
                    subtitleFont);
            meta.setSpacingAfter(14f);
            doc.add(meta);

            // Patient & Exam table
            PdfPTable infoTable = new PdfPTable(2);
            infoTable.setWidthPercentage(100);
            infoTable.setSpacingAfter(14f);

            addCell(infoTable, "Patient", labelFont, new Color(241, 245, 249));
            addCell(infoTable, "Examen Thoracique", labelFont, new Color(241, 245, 249));

            String patientBlock = patient != null
                    ? String.format("%s %s\nCode : %s\nNaissance : %d · Genre : %s",
                    patient.firstName(), patient.lastName(), patient.patientCode(), patient.birthYear(), patient.gender())
                    : "Patient #" + result.patientId();

            String examBlock = exam != null
                    ? String.format("Examen #%d · Modalité : %s\nStatut : %s\nNotes : %s",
                    exam.id(), exam.modality(), exam.status(),
                    exam.clinicalNotes() != null ? exam.clinicalNotes() : "N/A")
                    : "Examen #" + result.examId();

            addCell(infoTable, patientBlock, bodyFont, Color.WHITE);
            addCell(infoTable, examBlock, bodyFont, Color.WHITE);
            doc.add(infoTable);

            // AI Inference section
            Paragraph aiSection = new Paragraph("1. Résultat d'Inférence Intelligence Artificielle", sectionFont);
            aiSection.setSpacingAfter(6f);
            doc.add(aiSection);

            PdfPTable aiTable = new PdfPTable(2);
            aiTable.setWidthPercentage(100);
            aiTable.setSpacingAfter(14f);
            addCell(aiTable, "Prédiction : " + result.prediction(), labelFont,
                    "PNEUMONIA".equalsIgnoreCase(result.prediction()) ? new Color(254, 226, 226) : new Color(209, 250, 229));
            addCell(aiTable, String.format(Locale.ROOT, "Indice de confiance : %.2f %%", result.confidence() * 100.0), labelFont, Color.WHITE);
            addCell(aiTable, "Architecture : " + result.modelName() + " (" + result.modelVersion() + ")", bodyFont, Color.WHITE);
            addCell(aiTable, "Zone focale XAI : " + (result.heatmapRegion() != null && !result.heatmapRegion().isBlank() ? result.heatmapRegion() : "Globale"), bodyFont, Color.WHITE);
            doc.add(aiTable);

            // Optional Grad-CAM Heatmap Image
            if (result.heatmapBase64() != null && !result.heatmapBase64().isBlank()) {
                try {
                    String b64 = result.heatmapBase64();
                    if (b64.contains(",")) {
                        b64 = b64.substring(b64.indexOf(',') + 1);
                    }
                    byte[] imgBytes = Base64.getDecoder().decode(b64);
                    Image img = Image.getInstance(imgBytes);
                    img.scaleToFit(240f, 240f);
                    img.setAlignment(Element.ALIGN_CENTER);
                    Paragraph imgTitle = new Paragraph("Carte d'Attention XAI (Grad-CAM / Rollout)", sectionFont);
                    imgTitle.setSpacingAfter(6f);
                    doc.add(imgTitle);
                    doc.add(img);
                    Paragraph spacer = new Paragraph(" ");
                    spacer.setSpacingAfter(8f);
                    doc.add(spacer);
                } catch (Exception ignored) {
                    // Ignorer si la chaîne base64 est factice dans les tests unitaires
                }
            }

            // RAG Clinical Explanation
            Paragraph ragSection = new Paragraph("2. Synthèse Clinique (RAG Hybride & Vérification NLI)", sectionFont);
            ragSection.setSpacingAfter(6f);
            doc.add(ragSection);

            String explanationText = (result.explanation() != null && !result.explanation().isBlank())
                    ? result.explanation()
                    : "Explication RAG non générée pour cette inférence.";
            Paragraph ragBody = new Paragraph(explanationText, bodyFont);
            ragBody.setSpacingAfter(14f);
            doc.add(ragBody);

            // Doctor Validation
            Paragraph valSection = new Paragraph("3. Validation & Signature Médicale", sectionFont);
            valSection.setSpacingAfter(6f);
            doc.add(valSection);

            String valSummary = String.format(Locale.ROOT,
                    "Statut : %s\nMédecin validateur : %s\nDate de validation : %s\nConclusion du médecin : %s",
                    result.validationStatus() != null ? result.validationStatus() : "DRAFT",
                    result.validatedBy() != null ? result.validatedBy() : "En attente de validation",
                    result.validatedAt() != null ? DATE_FMT.format(result.validatedAt()) : "—",
                    result.doctorComment() != null && !result.doctorComment().isBlank()
                            ? result.doctorComment()
                            : "Aucune observation complémentaire.");
            Paragraph valBody = new Paragraph(valSummary, bodyFont);
            valBody.setSpacingAfter(18f);
            doc.add(valBody);

            Paragraph disclaimer = new Paragraph(
                    "AVERTISSEMENT : Document généré par le prototype académique MedVision X-RAG (EMSI). "
                            + "L'intelligence artificielle constitue une aide à l'interprétation et ne remplace en aucun cas le diagnostic d'un médecin qualifié.",
                    subtitleFont);
            doc.add(disclaimer);

            doc.close();
            return baos.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Erreur lors de la génération du rapport PDF : " + ex.getMessage(), ex);
        }
    }

    private void addCell(PdfPTable table, String text, Font font, Color bgColor) {
        PdfPCell cell = new PdfPCell(new Phrase(text, font));
        cell.setPadding(8f);
        cell.setBackgroundColor(bgColor);
        cell.setBorderColor(new Color(226, 232, 240));
        table.addCell(cell);
    }
}
