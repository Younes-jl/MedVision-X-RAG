const PREDICTION_LABELS = {
  PNEUMONIA: 'Suspicion de pneumonie',
  NORMAL: 'Aucun signe évocateur de pneumonie',
};

const MODALITY_LABELS = {
  CHEST_XRAY: 'Radiographie thoracique',
  THORAX_PA: 'Radiographie thoracique de face',
  THORAX_LATERAL: 'Radiographie thoracique de profil',
};

const EXAM_STATUS_LABELS = {
  PENDING_IMAGE: 'En attente de radiographie',
  READY_FOR_ANALYSIS: 'Radiographie ajoutée',
  ANALYZED: 'Analyse terminée',
};

const REPORT_STATUS_LABELS = {
  DRAFT: 'En attente de validation',
  VALIDATED: 'Validé par le médecin',
  PUBLISHED: 'Publié au patient',
};

const ROLE_LABELS = {
  ADMIN: 'Administrateur',
  DOCTOR: 'Médecin',
  RADIOLOGIST: 'Radiologue',
  TECHNICIAN: 'Technicien',
  PATIENT: 'Patient',
};

export function getPredictionLabel(prediction) {
  return PREDICTION_LABELS[prediction] || 'Résultat à confirmer';
}

export function getModalityLabel(modality) {
  return MODALITY_LABELS[modality] || 'Examen radiologique';
}

export function getExamStatusLabel(status) {
  return EXAM_STATUS_LABELS[status] || 'En cours';
}

export function getReportStatusLabel(status) {
  return REPORT_STATUS_LABELS[status] || 'En attente de validation';
}

export function getRoleLabel(role) {
  return ROLE_LABELS[role] || 'Équipe médicale';
}
