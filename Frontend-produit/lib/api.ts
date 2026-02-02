/**
 * Configuration API et fonctions pour communiquer avec le backend
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8888";

export interface Project {
  id: number;
  title: string;
  name: string;
  date: string;
  status: ProjectStatus;
  quartier?: string;
  type_developpement?: string;
  superficie?: number;
  unite_superficie?: string;
  vendeur?: string;
  intermediaire?: string;
  negociateur?: string;
  statut_disponibilite?: string;
  tri_net_projet?: number;
  tri_net_actionnaires?: number;
  tri_actionnaires_apres_carried?: number;
  motif?: string;
}

export type ProjectStatus =
  | "opportunite"
  | "rejete"
  | "etude_todo"
  | "etude_doing"
  | "retenu"
  | "negociation"
  | "securise"
  | "encours";

export interface HistoryEntry {
  id: number;
  projet_id: number;
  ancien_statut: ProjectStatus;
  nouveau_statut: ProjectStatus;
  motif: string | null;
  document_path: string | string[] | null;  // Peut être une string ou une liste
  date_changement: string;
  created_at: string;
}

export interface CreateOpportunityData {
  quartier: string;
  type_developpement: "gh" | "lot";
  superficie: number;
  unite_superficie: "m2" | "hec";
  nom?: string; // Optionnel, sera généré automatiquement
}

export interface UpdateProjectStatusData {
  nom?: string;
  statut?: ProjectStatus;
  // Champs pour la mise à jour complète du projet
  quartier?: string;
  type_developpement?: "gh" | "lot";
  superficie?: number;
  unite_superficie?: "m2" | "hec";
  motif?: string;
  document_path?: string;  // String JSON pour une liste de chemins
  // Pour le statut "retenu"
  vendeur?: string;
  intermediaire?: string;
  negociateur?: string;
  statut_disponibilite?: string;
  tri_net_projet?: number;
  tri_net_actionnaires?: number;
  tri_actionnaires_apres_carried?: number;
}

/**
 * Convertit un projet du backend en format frontend
 */
export function mapBackendProjectToFrontend(backendProject: any): Project {
  return {
    id: backendProject.id,
    title: backendProject.nom,
    name: backendProject.nom,
    date: backendProject.created_at,
    status: (backendProject.statut || "opportunite") as ProjectStatus,
    quartier: backendProject.quartier,
    type_developpement: backendProject.type_developpement as "gh" | "lot" | undefined,
    superficie: backendProject.superficie,
    unite_superficie: backendProject.unite_superficie as "m2" | "hec" | undefined,
    vendeur: backendProject.vendeur,
    intermediaire: backendProject.intermediaire,
    negociateur: backendProject.negociateur,
    statut_disponibilite: backendProject.statut_disponibilite,
    tri_net_projet: backendProject.tri_net_projet,
    tri_net_actionnaires: backendProject.tri_net_actionnaires,
    tri_actionnaires_apres_carried: backendProject.tri_actionnaires_apres_carried,
    motif: backendProject.motif,
  };
}
export type Me = {
  id: number
  email: string
  full_name?: string
  role?: string
  is_superadmin?: boolean
}

function getTokenFromCookie() {
  if (typeof document === "undefined") return null
  const m = document.cookie.match(/(?:^|;\s*)access_token=([^;]+)/)
  return m ? decodeURIComponent(m[1]) : null
}

export async function fetchMe(): Promise<Me> {
  const res = await fetch(`${API_BASE_URL}/auth/me`, {
    method: "GET",
    credentials: "include", // ✅ باش يتبعث cookie
  });
  if (!res.ok) throw new Error("Unauthorized");
  return res.json();
}


/**
 * Récupère tous les projets
 */
export async function fetchProjects(): Promise<Project[]> {
  try {
    const response = await fetch(`${API_BASE_URL}/api/projets`);
    if (!response.ok) {
      throw new Error(`Erreur HTTP: ${response.status}`);
    }
    const data = await response.json();
    return data.map(mapBackendProjectToFrontend);
  } catch (error) {
    console.error("Erreur lors de la récupération des projets:", error);
    throw error;
  }
}



/**
 * Récupère un projet par son ID
 */
export async function fetchProject(projectId: number): Promise<Project> {
  try {
    const response = await fetch(`${API_BASE_URL}/projets/${projectId}`);
    if (!response.ok) {
      throw new Error(`Erreur HTTP: ${response.status}`);
    }
    const data = await response.json();
    return mapBackendProjectToFrontend(data);
  } catch (error) {
    console.error("Erreur lors de la récupération du projet:", error);
    throw error;
  }
}

/**
 * Crée une nouvelle opportunité
 */
export async function createOpportunity(data: CreateOpportunityData): Promise<Project> {
  try {
    const response = await fetch(`${API_BASE_URL}/projets`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      let errorMessage = `Erreur HTTP: ${response.status}`;
      try {
        const errorData = await response.json();
        // Gérer différents formats d'erreur
        if (typeof errorData.detail === 'string') {
          errorMessage = errorData.detail;
        } else if (Array.isArray(errorData.detail)) {
          // Erreurs de validation Pydantic
          errorMessage = errorData.detail.map((err: any) => {
            let field = 'champ';
            if (err.loc) {
              if (Array.isArray(err.loc)) {
                field = err.loc.join('.');
              } else {
                field = String(err.loc);
              }
            }
            return `${field}: ${err.msg || err.message || 'Erreur de validation'}`;
          }).join(', ');
        } else if (errorData.detail && typeof errorData.detail === 'object') {
          errorMessage = JSON.stringify(errorData.detail);
        }
      } catch (e) {
        // Si on ne peut pas parser le JSON, utiliser le message par défaut
        console.error("Erreur lors du parsing de l'erreur:", e);
      }
      throw new Error(errorMessage);
    }
    const backendProject = await response.json();
    return mapBackendProjectToFrontend(backendProject);
  } catch (error) {
    console.error("Erreur lors de la création de l'opportunité:", error);
    throw error;
  }
}

/**
 * Met à jour le statut d'un projet
 */
export async function updateProjectStatus(
  projectId: number,
  data: UpdateProjectStatusData
): Promise<Project> {
  try {
    const response = await fetch(`${API_BASE_URL}/projets/${projectId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      let errorMessage = `Erreur HTTP: ${response.status}`;
      try {
        const errorData = await response.json();
        // Gérer différents formats d'erreur
        if (typeof errorData.detail === 'string') {
          errorMessage = errorData.detail;
        } else if (Array.isArray(errorData.detail)) {
          // Erreurs de validation Pydantic
          errorMessage = errorData.detail.map((err: any) => {
            let field = 'champ';
            if (err.loc) {
              if (Array.isArray(err.loc)) {
                field = err.loc.join('.');
              } else {
                field = String(err.loc);
              }
            }
            return `${field}: ${err.msg || err.message || 'Erreur de validation'}`;
          }).join(', ');
        } else if (errorData.detail && typeof errorData.detail === 'object') {
          errorMessage = JSON.stringify(errorData.detail);
        }
      } catch (e) {
        // Si on ne peut pas parser le JSON, utiliser le message par défaut
        console.error("Erreur lors du parsing de l'erreur:", e);
      }
      throw new Error(errorMessage);
    }
    const backendProject = await response.json();
    return mapBackendProjectToFrontend(backendProject);
  } catch (error) {
    console.error("Erreur lors de la mise à jour du projet:", error);
    throw error;
  }
}

/**
 * Supprime un projet
 */
export async function deleteProject(projectId: number): Promise<void> {
  try {
    const response = await fetch(`${API_BASE_URL}/projets/${projectId}`, {
      method: "DELETE",
    });
    
    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ detail: "Erreur inconnue" }));
      throw new Error(errorData.detail || `Erreur HTTP: ${response.status}`);
    }
  } catch (error) {
    console.error("Erreur lors de la suppression du projet:", error);
    throw error;
  }
}

/**
 * Upload un document pour l'historique d'un projet
 */
export async function uploadHistoriqueDocument(
  projectId: number,
  file: File
): Promise<{ document_path: string; file_path: string; original_filename: string }> {
  try {
    const formData = new FormData();
    formData.append("file", file);

    const response = await fetch(`${API_BASE_URL}/projets/${projectId}/historique/upload-document`, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ detail: "Erreur inconnue" }));
      let errorMessage = `Erreur HTTP: ${response.status}`;
      if (typeof errorData.detail === 'string') {
        errorMessage = errorData.detail;
      }
      throw new Error(errorMessage);
    }

    const data = await response.json();
    return {
      document_path: data.document_path || data.file_path,
      file_path: data.file_path || data.document_path,
      original_filename: data.original_filename || file.name,
    };
  } catch (error) {
    console.error("Erreur lors de l'upload du document:", error);
    throw error;
  }
}

/**
 * Récupère l'historique d'un projet
 */
export async function fetchProjectHistory(projectId: number): Promise<HistoryEntry[]> {
  try {
    const response = await fetch(`${API_BASE_URL}/projets/${projectId}/historique`);
    if (!response.ok) {
      throw new Error(`Erreur HTTP: ${response.status}`);
    }
    const data = await response.json();
    return data.map((entry: any) => {
      // Parser document_path si c'est une string JSON (liste)
      let documentPaths: string | string[] | null = null
      if (entry.document_path) {
        try {
          // Essayer de parser comme JSON (si c'est une liste)
          const parsed = JSON.parse(entry.document_path)
          if (Array.isArray(parsed)) {
            documentPaths = parsed
          } else {
            documentPaths = entry.document_path
          }
        } catch {
          // Si ce n'est pas du JSON, utiliser directement
          documentPaths = entry.document_path
        }
      }
      
      return {
      id: entry.id,
      projet_id: entry.projet_id,
      ancien_statut: entry.ancien_statut as ProjectStatus,
      nouveau_statut: entry.nouveau_statut as ProjectStatus,
      motif: entry.motif,
        document_path: documentPaths,
      date_changement: entry.date_changement,
      created_at: entry.created_at,
      }
    });
  } catch (error) {
    console.error("Erreur lors de la récupération de l'historique:", error);
    throw error;
  }
}

/**
 * Interfaces pour Foncier
 */
export interface Echeancier {
  id?: string;
  duree: string;
  dateCalculee?: string;
  pourcentage: string;
  montant: string;
}

export interface Parcelle {
  id?: string;
  typeSituation: string;
  nom: string;
  property_certificate_path?: string | string[];
}

export interface Acquisition {
  price_mad?: number;
  compromis_date?: string;
  echeanciers?: Echeancier[];
}

export interface Foncier {
  id?: number;
  google_maps_link?: string;
  surface_m2?: number;
  cadastral_plan_path?: string | string[];
  urbanisme_note_path?: string | string[];
  notes?: string;
  acquisition?: Acquisition;
  parcels?: Parcelle[];
}

/**
 * Récupère tous les fonciers d'un projet
 */
export async function fetchFonciers(projectId: number): Promise<Foncier[]> {
  try {
    const response = await fetch(`${API_BASE_URL}/projets/${projectId}/fonciers`);
    if (!response.ok) {
      if (response.status === 404) {
        return [];
      }
      throw new Error(`Erreur HTTP: ${response.status}`);
    }
    const data = await response.json();
    return data;
  } catch (error) {
    console.error("Erreur lors de la récupération des fonciers:", error);
    throw error;
  }
}

/**
 * Récupère un foncier par son ID
 */
export async function fetchFoncier(projectId: number, foncierId: number): Promise<Foncier> {
  try {
    const response = await fetch(`${API_BASE_URL}/projets/${projectId}/fonciers/${foncierId}`);
    if (!response.ok) {
      throw new Error(`Erreur HTTP: ${response.status}`);
    }
    return await response.json();
  } catch (error) {
    console.error("Erreur lors de la récupération du foncier:", error);
    throw error;
  }
}

/**
 * Crée un nouveau foncier
 */
export async function createFoncier(projectId: number, data: {
  google_maps_link: string;
  surface_m2: number;
  acquisition: any;
  parcels: any[];
  notes?: string;
}): Promise<{ message: string; id: number }> {
  try {
    const formData = new FormData();
    formData.append("google_maps_link", data.google_maps_link);
    formData.append("surface_m2", data.surface_m2.toString());
    formData.append("acquisition", JSON.stringify(data.acquisition));
    formData.append("parcels", JSON.stringify(data.parcels));
    if (data.notes) {
      formData.append("notes", data.notes);
    }

    const response = await fetch(`${API_BASE_URL}/projets/${projectId}/fonciers`, {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ detail: "Erreur inconnue" }));
      throw new Error(errorData.detail || `Erreur HTTP: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error("Erreur lors de la création du foncier:", error);
    throw error;
  }
}

/**
 * Met à jour un foncier
 */
export async function updateFoncier(
  projectId: number,
  foncierId: number,
  data: {
    google_maps_link: string;
    surface_m2: number;
    acquisition: any;
    parcels: any[];
    notes?: string;
  }
): Promise<Foncier> {
  try {
    const formData = new FormData();
    formData.append("google_maps_link", data.google_maps_link);
    formData.append("surface_m2", data.surface_m2.toString());
    formData.append("acquisition", JSON.stringify(data.acquisition));
    formData.append("parcels", JSON.stringify(data.parcels));
    if (data.notes) {
      formData.append("notes", data.notes);
    }

    const response = await fetch(`${API_BASE_URL}/projets/${projectId}/fonciers/${foncierId}`, {
      method: "PUT",
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ detail: "Erreur inconnue" }));
      throw new Error(errorData.detail || `Erreur HTTP: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error("Erreur lors de la mise à jour du foncier:", error);
    throw error;
  }
}

/**
 * Upload un document pour le foncier (plan cadastral ou note d'urbanisme)
 */
export async function uploadFoncierDocument(
  projectId: number,
  foncierId: number,
  file: File,
  documentType: "cadastral_plan" | "urbanisme_note",
  replace: boolean = false
): Promise<{ document_path: string; original_filename: string; [key: string]: any }> {
  try {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("document_type", documentType);
    formData.append("replace", replace.toString());

    const response = await fetch(
      `${API_BASE_URL}/projets/${projectId}/fonciers/${foncierId}/upload-document`,
      {
        method: "POST",
        body: formData,
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ detail: "Erreur inconnue" }));
      throw new Error(errorData.detail || `Erreur HTTP: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error("Erreur lors de l'upload du document foncier:", error);
    throw error;
  }
}

/**
 * Upload un certificat de propriété pour une parcelle
 */
export async function uploadParcelleCertificate(
  projectId: number,
  foncierId: number,
  parcelleId: number,
  file: File,
  replace: boolean = false
): Promise<{ document_path: string; original_filename: string; property_certificate_path: string | string[] }> {
  try {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("replace", replace.toString());

    const response = await fetch(
      `${API_BASE_URL}/projets/${projectId}/fonciers/${foncierId}/parcelles/${parcelleId}/upload-certificate`,
      {
        method: "POST",
        body: formData,
      }
    );

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ detail: "Erreur inconnue" }));
      throw new Error(errorData.detail || `Erreur HTTP: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error("Erreur lors de l'upload du certificat de parcelle:", error);
    throw error;
  }
}

/**
 * Récupère l'URL de prévisualisation d'un document
 */
export async function getDocumentPreviewUrl(documentPath: string): Promise<string> {
  try {
    const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8888/api";
    const baseUrl = apiBaseUrl.replace("/api", "");
    const response = await fetch(`${baseUrl}/api/projets/documents/preview?document_path=${encodeURIComponent(documentPath)}`);
    
    if (!response.ok) {
      throw new Error("Erreur lors de la récupération de l'URL du document");
    }
    
    const data = await response.json();
    return data.url;
  } catch (error) {
    console.error("Erreur lors de la récupération de l'URL de prévisualisation:", error);
    throw error;
  }
}

/**
 * Supprime un document
 */
export async function deleteDocument(documentPath: string): Promise<void> {
  try {
    const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8888/api";
    const baseUrl = apiBaseUrl.replace("/api", "");
    const response = await fetch(`${baseUrl}/api/projets/documents/delete?document_path=${encodeURIComponent(documentPath)}`, {
      method: "DELETE",
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ detail: "Erreur inconnue" }));
      throw new Error(errorData.detail || `Erreur HTTP: ${response.status}`);
    }
  } catch (error) {
    console.error("Erreur lors de la suppression du document:", error);
    throw error;
  }
}

