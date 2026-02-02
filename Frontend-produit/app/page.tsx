"use client"

import type React from "react"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { LoadingButton } from "@/components/ui/loading-button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useRouter } from "next/navigation" // Import useRouter
import { useLoading } from "@/contexts/loading-context"
import {
  fetchProjects,
  createOpportunity,
  updateProjectStatus,
  deleteProject,
  fetchProjectHistory,
  uploadHistoriqueDocument,
  type Project,
  type ProjectStatus,
  type HistoryEntry,
  type CreateOpportunityData,
  type UpdateProjectStatusData,
} from "@/lib/api"

type ProjectStatus =
  | "opportunite"
  | "rejete"
  | "etude_todo"
  | "etude_doing"
  | "retenu"
  | "negociation"
  | "securise"
  | "encours"

type HistoryEntry = {
  id: string
  date: Date
  oldStatus: ProjectStatus
  newStatus: ProjectStatus
  reason: string
  document?: { name: string; url: string }
}

type Project = {
  id: string
  title: string
  date: string
  status: ProjectStatus
  history: HistoryEntry[]
  name: string
  client?: string
  value?: string
  description?: string
  lastReason?: string
  lastDocument?: { name: string; url: string }
  motif?: string // Added for Retenu status
  kpis?: {
    // Added for Retenu status
    triNetProject: number
    triNetActionnaires: number
    triActionnairesApresCarried: number
  }
}

const STATUS_LABELS: Record<ProjectStatus, string> = {
  opportunite: "Opportunités Reçues",
  rejete: "Opportunités Rejetées",
  etude_todo: "À étudier",
  etude_doing: "En cours d'étude",
  retenu: "Retenu",
  negociation: "En négociation",
  securise: "Sécurisé",
  encours: "Projet en cours",
}

// Fonction helper pour formater le motif "retenu"
const formatRetenuMotif = (motif: string | null, nouveauStatut: ProjectStatus): React.ReactNode => {
  if (!motif) return null
  
  // Si c'est un statut "retenu", parser et structurer le motif
  if (nouveauStatut === "retenu") {
    const lines = motif.split(/\n/).filter(line => line.trim())
    
    // Chercher d'abord la ligne avec virgules (format: "Vendeur: ..., Intermédiaire: ..., Négociateur: ...")
    const commaLine = lines.find(line => {
      const trimmed = line.trim()
      return trimmed.includes(",") && 
             (trimmed.includes("Vendeur:") || trimmed.includes("Vendeur :")) &&
             (trimmed.includes("Intermédiaire:") || trimmed.includes("Intermédiaire :") || trimmed.includes("Intermediaire:") || trimmed.includes("Intermediaire :")) &&
             (trimmed.includes("Négociateur:") || trimmed.includes("Négociateur :") || trimmed.includes("Negociateur:") || trimmed.includes("Negociateur :"))
    })
    
    // Si on trouve une ligne avec virgules, parser et mettre les valeurs en gras
    if (commaLine) {
      const trimmed = commaLine.trim()
      // Splitter par virgules et parser chaque partie
      const parts = trimmed.split(',').map(part => part.trim())
      const formattedParts: React.ReactNode[] = []
      
      parts.forEach((part, index) => {
        // Pattern pour matcher "Label: valeur" ou "Label : valeur"
        const match = part.match(/^(Vendeur|Intermediaire|Intermédiaire|Negociateur|Négociateur)\s*:\s*(.+)$/i)
        
        if (match) {
          const label = match[1]
          const value = match[2].trim()
          formattedParts.push(
            <span key={`${label}-${index}`}>
              {label}: <span className="font-bold">{value}</span>
            </span>
          )
        } else {
          // Si le pattern ne matche pas, afficher tel quel
          formattedParts.push(part)
        }
        
        // Ajouter la virgule sauf pour le dernier élément
        if (index < parts.length - 1) {
          formattedParts.push(", ")
        }
      })
      
      return <div className="text-sm">{formattedParts}</div>
    }
    
    // Sinon, fallback sur l'ancienne logique (au cas où)
    const fields: { [key: string]: string } = {}
    const seen = new Set<string>()
    
    // Extraire les champs uniques (mais ignorer "Statut disponibilité")
    lines.forEach(line => {
      const trimmed = line.trim()
      if (trimmed.startsWith("Vendeur:")) {
        const value = trimmed.replace(/^Vendeur:\s*/i, "").trim()
        if (value && !seen.has("Vendeur")) {
          fields["Vendeur"] = value
          seen.add("Vendeur")
        }
      } else if (trimmed.startsWith("Intermediaire:") || trimmed.startsWith("Intermédiaire:")) {
        const value = trimmed.replace(/^Intermediaire:\s*/i, "").replace(/^Intermédiaire:\s*/i, "").trim()
        if (value && !seen.has("Intermediaire")) {
          fields["Intermédiaire"] = value
          seen.add("Intermediaire")
        }
      } else if (trimmed.startsWith("Negociateur:") || trimmed.startsWith("Négociateur:")) {
        const value = trimmed.replace(/^Negociateur:\s*/i, "").replace(/^Négociateur:\s*/i, "").trim()
        if (value && !seen.has("Negociateur")) {
          fields["Négociateur"] = value
          seen.add("Negociateur")
        }
      }
      // Ignorer "Statut disponibilité" - ne pas l'extraire
    })
    
    // Afficher seulement Vendeur, Intermédiaire, Négociateur (sans Statut disponibilité)
    const fieldOrder = ["Vendeur", "Intermédiaire", "Négociateur"]
    const displayFields = fieldOrder.filter(key => fields[key])
    
    if (displayFields.length > 0) {
      return (
        <div className="text-sm">
          {displayFields.map((key, index) => (
            <span key={key}>
              {key}: {fields[key]}
              {index < displayFields.length - 1 ? ", " : ""}
            </span>
          ))}
        </div>
      )
    }
    
    return null
  }
  
  // Pour les autres statuts, afficher le motif normalement
  return <div>{motif}</div>
}

// Les projets sont maintenant chargés depuis l'API

const REJECTION_REASONS = {
  opportunite: [
    "Prix d'acquisition excessif / non justifié",
    "Situation juridique non assainie",
    "Contraintes urbanistiques",
    "Localisation peu attractive",
    "Marché local peu porteur",
    "Intermédiation complexe",
    "Manque de documentation",
  ],
  etude_doing: [
    "Situation juridique",
    "Urbanisme défavorable",
    "Localisation peu attractive",
    "Marché local peu porteur",
    "Intermédiation complexe",
    "KPIs faibles",
    "COMIOP peu favorable",
  ],
  negociation: [
    "Divergences sur les termes d'achat / partenariat",
    "Problèmes d'intermédiation",
    "Attitude du vendeur peu coopérative",
  ],
}

export default function Dashboard() {
  const router = useRouter() // Initialize useRouter
  const { setLoading } = useLoading()
  const [projects, setProjects] = useState<Project[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [projectHistories, setProjectHistories] = useState<Record<number, HistoryEntry[]>>({})
  const [selectedProject, setSelectedProject] = useState<Project | null>(null)
  const [statusModalOpen, setStatusModalOpen] = useState(false)
  const [reasonModalOpen, setReasonModalOpen] = useState(false)
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editProjectQuartier, setEditProjectQuartier] = useState("")
  const [editProjectDevType, setEditProjectDevType] = useState<"gh" | "lot">("gh")
  const [editProjectSuperficie, setEditProjectSuperficie] = useState("")
  const [editProjectSuperficieUnit, setEditProjectSuperficieUnit] = useState<"m2" | "hec">("m2")
  const [newOpportunityQuartier, setNewOpportunityQuartier] = useState("")
  const [newOpportunityDevType, setNewOpportunityDevType] = useState<"gh" | "lot">("gh")
  const [newOpportunitySuperficie, setNewOpportunitySuperficie] = useState("")
  const [newOpportunitySuperficieUnit, setNewOpportunitySuperficieUnit] = useState<"m2" | "hec">("m2")
  const [newOpportunityTitle, setNewOpportunityTitle] = useState("") // Kept for backward compatibility if needed
  const [notification, setNotification] = useState<string>("")
  const [documentPreviewUrl, setDocumentPreviewUrl] = useState<string | null>(null)
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [projectToDelete, setProjectToDelete] = useState<Project | null>(null) // Changed to Project | null
  const [isDeleting, setIsDeleting] = useState(false) // État pour empêcher les doubles clics
  const [isCreatingOpportunity, setIsCreatingOpportunity] = useState(false) // État pour le chargement de création
  const [draggedProject, setDraggedProject] = useState<Project | null>(null)
  const [showUserMenu, setShowUserMenu] = useState(false)

  // State variables that were previously outside the component
  const [selectedReasons, setSelectedReasons] = useState<string[]>([])
  const [otherReason, setOtherReason] = useState("")
  const [historyModalOpen, setHistoryModalOpen] = useState(false) // Add history modal state
  const [historyProject, setHistoryProject] = useState<Project | null>(null)
  const [showHistory, setShowHistory] = useState(false) // Declare showHistory
  const [newStatus, setNewStatus] = useState<ProjectStatus | "">("")
  const [reason, setReason] = useState("")
  const [documents, setDocuments] = useState<File[]>([])
  const [pendingStatusChange, setPendingStatusChange] = useState<{
    projectId: number
    oldStatus: ProjectStatus
    newStatus: ProjectStatus
  } | null>(null)

  // State variables for modals
  const [newOpportunityModalOpen, setNewOpportunityModalOpen] = useState(false) // Added this state
  const [retenuModalOpen, setRetenuModalOpen] = useState(false)
  const [selectedVendor, setSelectedVendor] = useState("")
  const [selectedIntermediary, setSelectedIntermediary] = useState("")
  const [selectedNegotiator, setSelectedNegotiator] = useState("")
  const [availabilityStatus, setAvailabilityStatus] = useState("Disponible")

  // Charger les projets au démarrage
  useEffect(() => {
    loadProjects()
  }, [])

  const loadProjects = async () => {
    try {
      setIsLoading(true)
      const loadedProjects = await fetchProjects()
      setProjects(loadedProjects)
      
      // Charger l'historique pour tous les projets
      await loadAllProjectsHistory(loadedProjects)
    } catch (error) {
      console.error("Erreur lors du chargement des projets:", error)
      showNotification("Erreur lors du chargement des projets")
    } finally {
      setIsLoading(false)
    }
  }

  const loadAllProjectsHistory = async (projectsList: Project[]) => {
    try {
      // Charger l'historique pour tous les projets en parallèle
      const historyPromises = projectsList.map(async (project) => {
        const projectId = typeof project.id === 'string' ? parseInt(project.id) : project.id
        try {
          const history = await fetchProjectHistory(projectId)
          return { projectId, history }
        } catch (error) {
          console.error(`[HISTORY] Erreur lors du chargement de l'historique pour le projet ${projectId}:`, error)
          return { projectId, history: [] }
        }
      })
      
      const histories = await Promise.all(historyPromises)
      
      // Mettre à jour l'état avec tous les historiques
      const historiesMap: Record<number, HistoryEntry[]> = {}
      histories.forEach(({ projectId, history }) => {
        historiesMap[projectId] = history
      })
      
      setProjectHistories((prev) => ({ ...prev, ...historiesMap }))
    } catch (error) {
      console.error("[HISTORY] Erreur lors du chargement des historiques:", error)
    }
  }

  // KPIs and Progress Bars
  const totalOpportunities = projects.length
  const activeProjects = projects.filter((p) => p.status === "encours").length
  const securedProjects = projects.filter((p) => p.status === "securise").length
  const rejectedProjects = projects.filter((p) => p.status === "rejete").length

  const level1 = projects.filter((p) => p.status === "etude_todo" || p.status === "etude_doing").length
  const level2 = projects.filter((p) => p.status === "retenu" || p.status === "negociation").length
  const level3 = projects.filter((p) => p.status === "securise").length
  const level4 = projects.filter((p) => p.status === "encours").length

  const pipelineConversion =
    totalOpportunities > 0 ? ((securedProjects + activeProjects) / totalOpportunities) * 100 : 0
  const inProgress = totalOpportunities > 0 ? ((level1 + level2) / totalOpportunities) * 100 : 0
  const rejectionRate = totalOpportunities > 0 ? (rejectedProjects / totalOpportunities) * 100 : 0

  // Handlers and Modals
  const handleChangeStatus = (project: Project) => {
    setSelectedProject(project)
    setNewStatus("")
    setReason(project.lastReason || "")
    setDocuments([])
    setStatusModalOpen(true)
  }

  // Fonction pour parser le nom du projet (format: quartier_type_superficie_unite)
  const parseProjectName = (name: string) => {
    const parts = name.split('_')
    if (parts.length >= 4) {
      return {
        quartier: parts[0],
        type: parts[1] as "gh" | "lot",
        superficie: parts[2],
        unite: parts[3] as "m2" | "hec"
      }
    }
    return null
  }

  const handleEditProject = (project: Project) => {
    setSelectedProject(project)
    
    // Parser le nom ou utiliser les données du projet
    const parsed = parseProjectName(project.title || project.name || "")
    
    if (parsed) {
      // Utiliser les valeurs parsées du nom
      setEditProjectQuartier(parsed.quartier)
      setEditProjectDevType(parsed.type)
      setEditProjectSuperficie(parsed.superficie)
      setEditProjectSuperficieUnit(parsed.unite)
    } else {
      // Utiliser les valeurs de la DB si disponibles
      setEditProjectQuartier(project.quartier || "")
      setEditProjectDevType((project.type_developpement as "gh" | "lot") || "gh")
      setEditProjectSuperficie(project.superficie?.toString() || "")
      setEditProjectSuperficieUnit((project.unite_superficie as "m2" | "hec") || "m2")
    }
    
    setEditModalOpen(true)
  }

  const generateEditProjectName = () => {
    if (!editProjectQuartier || !editProjectSuperficie) return ""
    const num = Number.parseFloat(editProjectSuperficie.replace(/\s/g, ""))
    const superficieStr = num % 1 === 0 ? String(num) : String(num)
    return `${editProjectQuartier}_${editProjectDevType}_${superficieStr}_${editProjectSuperficieUnit}`
  }

  const saveEditedProject = async () => {
    if (!selectedProject) return

    try {
      const projectId = typeof selectedProject.id === 'string' 
        ? parseInt(selectedProject.id) 
        : selectedProject.id
      
      // Générer le nom automatiquement
      const nom = generateEditProjectName()
      
      // Envoyer la superficie originale avec l'unité originale
      // Le backend fera la conversion en m² pour le stockage mais gardera l'original pour le nom
      const updateData: UpdateProjectStatusData = {
        nom: nom,
        quartier: editProjectQuartier,
        type_developpement: editProjectDevType,
        superficie: parseFloat(editProjectSuperficie.replace(/\s/g, "")),
        unite_superficie: editProjectSuperficieUnit, // Envoyer l'unité originale pour le nom
      }
      
      console.log("[EDIT PROJECT] Données envoyées:", updateData)
      
      // Mettre à jour le projet via l'API
      await updateProjectStatus(projectId, updateData)
      
      // Recharger les projets depuis le backend pour s'assurer que la modification est persistée
      await loadProjects()
      
      showNotification("Projet modifié avec succès")
      setEditModalOpen(false)
      setEditProjectQuartier("")
      setEditProjectDevType("gh")
      setEditProjectSuperficie("")
      setEditProjectSuperficieUnit("m2")
      setSelectedProject(null)
    } catch (error) {
      console.error("Erreur lors de la modification:", error)
      showNotification("Erreur lors de la modification du projet")
    }
  }

  const confirmStatusChange = () => {
    if (!selectedProject || !newStatus) return


    if (newStatus === "retenu") {
      const projectId = typeof selectedProject.id === 'string' ? parseInt(selectedProject.id) : selectedProject.id
      setPendingStatusChange({
        projectId: projectId,
        oldStatus: selectedProject.status,
        newStatus: "retenu",
      })
      setStatusModalOpen(false)
      setRetenuModalOpen(true)
    } else if (newStatus === "rejete") {
      const projectId = typeof selectedProject.id === 'string' ? parseInt(selectedProject.id) : selectedProject.id
      setPendingStatusChange({
        projectId: projectId,
        oldStatus: selectedProject.status,
        newStatus: "rejete",
      })
      setStatusModalOpen(false)
      setSelectedReasons([])
      setOtherReason("")
      setDocuments([])
      setReasonModalOpen(true)
    } else {
      const projectId = typeof selectedProject.id === 'string' ? parseInt(selectedProject.id) : selectedProject.id
      setPendingStatusChange({
        projectId: projectId,
        oldStatus: selectedProject.status,
        newStatus: newStatus as ProjectStatus,
      })
      setStatusModalOpen(false)
      setReason("")
      setDocuments([])
      setReasonModalOpen(true)
    }
  }

  const applyStatusChange = async (finalReason: string) => {
    if (!pendingStatusChange || !finalReason.trim()) return

    setLoading(true, "Enregistrement du changement de statut...")
    try {
      const projectId = pendingStatusChange.projectId
      let documentPath: string | undefined = undefined

      // Uploader tous les documents si présents
      // Stocker les documents avec leur nom original : [{path, name}, ...]
      let documentData: Array<{path: string; name: string}> = []
      if (documents.length > 0) {
        try {
          // Uploader tous les fichiers en parallèle
          const uploadPromises = documents.map(file => uploadHistoriqueDocument(projectId, file))
          const uploadResults = await Promise.all(uploadPromises)
          documentData = uploadResults.map(result => ({
            path: result.document_path,
            name: result.original_filename || result.document_path.split('/').pop() || 'document.pdf'
          }))
        } catch (uploadError) {
          console.error("Erreur lors de l'upload des documents:", uploadError)
          showNotification("Erreur lors de l'upload des documents, mais le changement de statut sera enregistré")
        }
      }

      // Convertir la liste en JSON string pour le backend (avec path et name)
      const documentPathValue = documentData.length > 0 
        ? JSON.stringify(documentData) 
        : undefined

      const updateData: UpdateProjectStatusData = {
        statut: pendingStatusChange.newStatus,
        motif: finalReason,
        document_path: documentPathValue,
      }

      const updatedProject = await updateProjectStatus(projectId, updateData)
      setProjects((prev) =>
        prev.map((p) => (p.id === updatedProject.id ? updatedProject : p))
      )

      // Recharger l'historique pour ce projet
      await loadProjectHistory(projectId)

      setReasonModalOpen(false)
      setReason("")
      setOtherReason("")
      setSelectedReasons([])
      setDocuments([])
      setPendingStatusChange(null)
      setSelectedProject(null)
      showNotification(`Niveau du projet mis à jour avec succès`)
    } catch (error) {
      console.error("Erreur lors de la mise à jour du statut:", error)
      showNotification("Erreur lors de la mise à jour du statut")
    } finally {
      setLoading(false)
    }
  }

  const saveReasonAndDocument = () => {
    if (!pendingStatusChange || (!reason.trim() && !otherReason.trim() && !selectedReasons.length)) return

    const historyEntry: HistoryEntry = {
      id: Date.now().toString(),
      date: new Date(),
      oldStatus: pendingStatusChange.oldStatus,
      newStatus: pendingStatusChange.newStatus,
      reason: reason.trim() || otherReason.trim() || selectedReasons.join(", "),
      document: document ? { name: document.name, url: URL.createObjectURL(document) } : undefined,
    }

    setProjects((prev) =>
      prev.map((p) =>
        p.id === pendingStatusChange.projectId
          ? {
              ...p,
              status: pendingStatusChange.newStatus,
              history: [...p.history, historyEntry],
              lastReason: reason.trim() || otherReason.trim() || selectedReasons.join(", "),
              lastDocument: document ? { name: document.name, url: URL.createObjectURL(document) } : p.lastDocument,
            }
          : p,
      ),
    )

    setReasonModalOpen(false)
    setReason("")
    setOtherReason("")
    setSelectedReasons([])
    setDocuments([])
    setPendingStatusChange(null)
    setSelectedProject(null)
    showNotification(`Niveau du projet mis à jour avec succès`)
  }

  const openDeleteModal = (project: Project) => {
    // Empêcher d'ouvrir le modal si une suppression est en cours
    if (isDeleting) return
    
    setProjectToDelete(project)
    setShowDeleteConfirm(true)
  }

  const confirmDelete = async () => {
    if (!projectToDelete || isDeleting) return

    setIsDeleting(true)

    try {
      const projectId = typeof projectToDelete.id === 'string' 
        ? parseInt(projectToDelete.id) 
        : projectToDelete.id
      
      // Fermer le modal immédiatement pour éviter les doubles clics
      setShowDeleteConfirm(false)
      
      await deleteProject(projectId)
      
      // Recharger les projets depuis le backend
      await loadProjects()
      
      showNotification("Projet supprimé avec succès")
    } catch (error) {
      console.error("Erreur lors de la suppression:", error)
      showNotification(`Erreur lors de la suppression du projet: ${error instanceof Error ? error.message : 'Erreur inconnue'}`)
    } finally {
      setProjectToDelete(null)
      setIsDeleting(false)
    }
  }

  const deleteHistoryEntry = (projectId: string, entryId: string) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, history: p.history.filter((h) => h.id !== entryId) } : p)),
    )
  }

  const statuses: ProjectStatus[] = [
    "opportunite",
    "rejete",
    "etude_todo",
    "etude_doing",
    "retenu",
    "negociation",
    "securise",
    "encours",
  ]
  type CurrentUser = {
  id: string | number
  email: string
  full_name?: string
  name?: string
  avatar_url?: string
}

const [user, setUser] = useState<CurrentUser | null>(null)
const [userLoading, setUserLoading] = useState(true)

useEffect(() => {
  let mounted = true

  async function loadMe() {
    try {
      setUserLoading(true)

      const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8888/api"
      // adapte si ton endpoint est différent:
      const res = await fetch(`${apiBase}/auth/me`, {
        credentials: "include", // si tu utilises cookie
        headers: {
          "Content-Type": "application/json",
          // si tu utilises Bearer token dans cookie/localstorage, ajoute Authorization ici
          // Authorization: `Bearer ${token}`,
        },
      })

      if (!res.ok) throw new Error("Not authenticated")
      const data = (await res.json()) as CurrentUser

      if (mounted) setUser(data)
    } catch {
      if (mounted) setUser(null)
    } finally {
      if (mounted) setUserLoading(false)
    }
  }

  loadMe()
  return () => {
    mounted = false
  }
}, [])



async function handleLogout() {
  try {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8888/api"
    // adapte si ton endpoint est différent:
    await fetch(`${apiBase}/auth/logout`, {
      method: "POST",
      credentials: "include",
    })
  } catch {
    // même si ça échoue, on force le logout côté front
  } finally {
    setUser(null)
    setShowUserMenu(false)

    // si tu utilises cookie access_token côté front (comme ton api.ts):
    document.cookie = "access_token=; Path=/; Max-Age=0; SameSite=Lax"

    router.push("/login")
  }
}

  const getStatusColor = (status: ProjectStatus) => {
    switch (status) {
      case "securise":
        return "from-green-500/20 to-emerald-500/10"
      case "encours":
        return "from-blue-500/20 to-cyan-500/10"
      case "rejete":
        return "from-red-500/20 to-rose-500/10"
      case "negociation":
      case "retenu":
        return "from-blue-500/15 to-indigo-500/10"
      default:
        return "from-gray-500/15 to-slate-500/10"
    }
  }

  const getStatusDot = (status: ProjectStatus) => {
    switch (status) {
      case "securise":
        return "bg-green-500"
      case "encours":
        return "bg-blue-500"
      case "rejete":
        return "bg-red-500"
      case "negociation":
      case "retenu":
        return "bg-blue-400"
      default:
        return "bg-gray-400"
    }
  }

  const openProjectModal = (project: Project) => {
    router.push(`/projet/${project.id}`)
  }

  const handleNewOpportunity = () => {
    setNewOpportunityQuartier("")
    setNewOpportunityDevType("gh")
    setNewOpportunitySuperficie("")
    setNewOpportunitySuperficieUnit("m2")
    setNewOpportunityTitle("")
    setNewOpportunityModalOpen(true) // Fixed undeclared variable
  }

  const formatSuperficie = (value: string): string => {
    const num = Number.parseFloat(value.replace(/\s/g, ""))
    if (isNaN(num)) return ""
    return num.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/,/g, " ")
  }

  const generateOpportunityName = (): string => {
    if (!newOpportunityQuartier || !newOpportunitySuperficie) return ""
    // Convertir la superficie en nombre puis formater sans forcer les décimales inutiles
    const num = Number.parseFloat(newOpportunitySuperficie.replace(/\s/g, ""))
    if (isNaN(num)) return ""
    // Formater : si entier, pas de décimales, sinon garder le point décimal
    const superficieStr = num % 1 === 0 ? num.toString() : num.toString()
    return `${newOpportunityQuartier}_${newOpportunityDevType}_${superficieStr}_${newOpportunitySuperficieUnit}`
  }

  const saveNewOpportunity = async () => {
    if (!newOpportunityQuartier || !newOpportunitySuperficie) return

    setLoading(true, "Création de l'opportunité...")
    setIsCreatingOpportunity(true)
    try {
      // Envoyer la superficie originale avec l'unité originale
      // Le backend fera la conversion en m² pour le stockage mais gardera l'original pour le nom
      const data: CreateOpportunityData = {
        quartier: newOpportunityQuartier,
        type_developpement: newOpportunityDevType,
        superficie: parseFloat(newOpportunitySuperficie.replace(/\s/g, "")),
        unite_superficie: newOpportunitySuperficieUnit, // Envoyer l'unité originale pour le nom
      }

      const newProject = await createOpportunity(data)
      setProjects((prev) => [...prev, newProject])
      setNewOpportunityModalOpen(false)
      setNewOpportunityQuartier("")
      setNewOpportunityDevType("gh")
      setNewOpportunitySuperficie("")
      setNewOpportunitySuperficieUnit("m2")
      setNewOpportunityTitle("")
      showNotification("Nouvelle opportunité créée avec succès !")
    } catch (error) {
      console.error("Erreur lors de la création de l'opportunité:", error)
      const errorMessage = error instanceof Error ? error.message : "Erreur lors de la création de l'opportunité"
      showNotification(errorMessage)
    } finally {
      setIsCreatingOpportunity(false)
      setLoading(false)
    }
  }

  const showNotification = (message: string) => {
    setNotification(message)
    setTimeout(() => {
      setNotification("")
    }, 3000)
  }

  const handleDragStart = (e: React.DragEvent, project: Project) => {
    setDraggedProject(project)
    e.dataTransfer.effectAllowed = "move"
  }

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = "move"
  }

  const handleDrop = (e: React.DragEvent, targetStatus: ProjectStatus) => {
    e.preventDefault()
    if (!draggedProject) return


    if (targetStatus === "retenu" && draggedProject.status === "etude_doing") {
      setSelectedProject(draggedProject)
      setPendingStatusChange(null)
      const projectId = typeof draggedProject.id === 'string' ? parseInt(draggedProject.id) : draggedProject.id
      setPendingStatusChange({
        projectId: projectId,
        oldStatus: draggedProject.status,
        newStatus: "retenu",
      })
      setRetenuModalOpen(true)
      return
    } else if (targetStatus === "rejete") {
      const projectId = typeof draggedProject.id === 'string' ? parseInt(draggedProject.id) : draggedProject.id
      setPendingStatusChange({
        projectId: projectId,
        oldStatus: draggedProject.status,
        newStatus: "rejete",
      })
      setSelectedProject(draggedProject)
      setSelectedReasons([])
      setOtherReason("")
      setDocuments([])
      setReasonModalOpen(true)
    } else {
      const projectId = typeof draggedProject.id === 'string' ? parseInt(draggedProject.id) : draggedProject.id
      setPendingStatusChange({
        projectId: projectId,
        oldStatus: draggedProject.status,
        newStatus: targetStatus,
      })
      setReason("")
      setDocuments([])
      setReasonModalOpen(true)
    }

    setDraggedProject(null)
  }

  const getAvailableStatuses = (currentStatus: ProjectStatus): ProjectStatus[] => {
    return statuses.filter((s) => s !== currentStatus)
  }

  const loadProjectHistory = async (projectId: number) => {
    try {
      const history = await fetchProjectHistory(projectId)
      setProjectHistories((prev) => ({ ...prev, [projectId]: history }))
    } catch (error) {
      console.error(`[HISTORY] Erreur lors du chargement de l'historique pour le projet ${projectId}:`, error)
    }
  }

  const handleViewHistory = async (project: Project) => {
    const projectId = typeof project.id === 'string' ? parseInt(project.id) : project.id
    setHistoryProject(project)
    
    // Charger l'historique si pas déjà chargé
    if (!projectHistories[projectId]) {
      await loadProjectHistory(projectId)
    }
    
    setShowHistory(true)
  }

  const confirmRetenuStatus = async () => {
    if (!selectedProject) return

    setLoading(true, "Enregistrement du statut retenu...")
    try {
      const projectId = typeof selectedProject.id === 'string' 
        ? parseInt(selectedProject.id) 
        : selectedProject.id

      const updateData: UpdateProjectStatusData = {
        statut: "retenu",
        vendeur: selectedVendor,
        intermediaire: selectedIntermediary,
        negociateur: selectedNegotiator,
        statut_disponibilite: availabilityStatus,
        tri_net_projet: selectedProject.tri_net_projet,
        tri_net_actionnaires: selectedProject.tri_net_actionnaires,
        tri_actionnaires_apres_carried: selectedProject.tri_actionnaires_apres_carried,
        motif: `Vendeur: ${selectedVendor}, Intermédiaire: ${selectedIntermediary}, Négociateur: ${selectedNegotiator}`,
      }

      const updatedProject = await updateProjectStatus(projectId, updateData)
      setProjects((prev) => prev.map((p) => (p.id === updatedProject.id ? updatedProject : p)))

      // Recharger l'historique pour ce projet
      await loadProjectHistory(projectId)

      setRetenuModalOpen(false)
      setPendingStatusChange(null)
      setSelectedProject(null)
      setSelectedVendor("")
      setSelectedIntermediary("")
      setSelectedNegotiator("")
      setAvailabilityStatus("Disponible")
      showNotification("Projet marqué comme retenu avec succès")
    } catch (error) {
      console.error("Erreur lors de la mise à jour du statut retenu:", error)
      showNotification("Erreur lors de la mise à jour du statut")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      {notification && (
        <div className="fixed top-6 right-6 z-50 bg-green-500 text-white px-6 py-3 rounded-xl shadow-lg flex items-center gap-3 animate-in slide-in-from-top">
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          <span className="font-medium">{notification}</span>
        </div>
      )}

      <header className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <img src="/images/lazrak-20group-20logo-20-281-29.png" alt="A.Lazrak Logo" className="h-12 object-contain" />
        </div>
        {/* </CHANGE> */}
        <div className="flex items-center gap-3">
          <Button
            onClick={handleNewOpportunity}
            className="bg-black text-white hover:bg-gray-800 rounded-xl px-4 py-2 text-sm font-medium border border-black"
          >
            + Nouvelle opportunité
          </Button>

          {/* User Menu */}
          <div className="relative">
            <button
              onClick={() => setShowUserMenu(!showUserMenu)}
              className="w-10 h-10 rounded-full flex items-center justify-center border-2 border-black hover:shadow-lg transition-all hover:scale-105 overflow-hidden"
            >
              <img 
                src="/images/lazrak-logo-small.png" 
                alt="User" 
                className="w-full h-full object-cover"
              />
            </button>

            {showUserMenu && (
              <div className="absolute right-0 mt-2 w-56 bg-white rounded-xl border-2 border-black shadow-xl z-50">
                <div className="p-3 border-b border-gray-200">
                 <p className="text-sm font-semibold text-black">
  {userLoading ? "Chargement..." : (user?.full_name || user?.name || "Utilisateur")}
</p>
<p className="text-xs text-gray-500">
  {userLoading ? "…" : (user?.email || "")}
</p>

                </div>

                <div className="p-2">
                  <button
                    disabled
                    className="w-full flex items-center gap-3 px-3 py-2 text-sm text-gray-400 rounded-lg cursor-not-allowed"
                  >
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z"
                      />
                    </svg>
                    Gestion des utilisateurs
                    <span className="ml-auto text-xs bg-gray-100 px-2 py-0.5 rounded">Bientôt</span>
                  </button>

                  <button
                    onClick={handleLogout}
  className="w-full flex items-center gap-3 px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors"
>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"
                      />
                    </svg>
                    Déconnexion
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {showUserMenu && <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />}

      <div className="grid grid-cols-3 gap-6 mb-6">
        {/* Left: KPIs Card */}
        <div className="col-span-2">
          <Card className="border border-black rounded-2xl shadow-sm bg-white h-full">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-semibold text-black flex items-center gap-2">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                  />
                </svg>
                Vue d'ensemble
              </CardTitle>
              <p className="text-xs text-gray-500 mt-1">Métriques clés de performance</p>
            </CardHeader>
            <CardContent>
              <div className="space-y-6">
                <div className="grid grid-cols-4 gap-3">
                  <div
                    className="p-4 rounded-xl border border-black hover:shadow-md transition-all"
                    style={{ backgroundColor: "#F59E0B1A" }}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <svg
                        className="w-4 h-4"
                        style={{ color: "#F59E0B" }}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                        />
                      </svg>
                      <p className="text-xs font-medium text-gray-500">Total Opportunités</p>
                    </div>
                    <p className="text-2xl font-bold text-black">{totalOpportunities}</p>
                  </div>

                  <div
                    className="p-4 rounded-xl border border-black hover:shadow-md transition-all"
                    style={{ backgroundColor: "#3B82F61A" }}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <svg
                        className="w-4 h-4"
                        style={{ color: "#3B82F6" }}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M13 10V3L4 14h7v7l9-11h-7z"
                        />
                      </svg>
                      <p className="text-xs font-medium text-gray-500">Projets Actifs</p>
                    </div>
                    <p className="text-2xl font-bold text-black">{activeProjects}</p>
                  </div>

                  <div
                    className="p-4 rounded-xl border border-black hover:shadow-md transition-all"
                    style={{ backgroundColor: "#8B5CF61A" }}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <svg
                        className="w-4 h-4"
                        style={{ color: "#8B5CF6" }}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                      </svg>
                      <p className="text-xs font-medium text-gray-500">Sécurisés</p>
                    </div>
                    <p className="text-2xl font-bold text-black">{securedProjects}</p>
                  </div>

                  <div
                    className="p-4 rounded-xl border border-black hover:shadow-md transition-all"
                    style={{ backgroundColor: "#0D94881A" }}
                  >
                    <div className="flex items-center gap-2 mb-2">
                      <svg
                        className="w-4 h-4"
                        style={{ color: "#0D9488" }}
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                      </svg>
                      <p className="text-xs font-medium text-gray-500">Rejetés</p>
                    </div>
                    <p className="text-2xl font-bold text-black">{rejectedProjects}</p>
                  </div>
                </div>

                {/* Pipeline de conversion */}
                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-gray-600">Pipeline de conversion</span>
                      <span className="text-xs font-semibold text-black">{Math.round(pipelineConversion)}%</span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-black rounded-full transition-all duration-300"
                        style={{ width: `${pipelineConversion}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-gray-600">En cours</span>
                      <span className="text-xs font-semibold text-black">{Math.round(inProgress)}%</span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gray-600 rounded-full transition-all duration-300"
                        style={{ width: `${inProgress}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-gray-600">Taux de rejet</span>
                      <span className="text-xs font-semibold text-red-600">{Math.round(rejectionRate)}%</span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-red-500 rounded-full transition-all duration-300"
                        style={{ width: `${rejectionRate}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Right: Entonnoir Card */}
        <div className="col-span-1">
          <Card className="border border-black rounded-2xl shadow-sm bg-white h-full">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg font-semibold text-black flex items-center gap-2">
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M3 4h13M3 8h9m-9 4h9m5-4v12m0 0l-4-4m4 4l4-4"
                  />
                </svg>
                Entonnoir
              </CardTitle>
              <p className="text-xs text-gray-500 mt-1">Progression des niveaux</p>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="flex items-center gap-3 p-4 bg-white rounded-xl border border-gray-200 border-l-4 border-l-[#3B82F6] hover:shadow-sm transition-shadow">
                  <div className="w-3 h-3 rounded-full bg-[#3B82F6]" />
                  <div className="flex-1 flex items-center justify-between">
                    <span className="text-sm font-medium text-black">Niveau 1</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xl font-semibold text-black">{level1}</span>
                      <span className="text-xs text-gray-400">{((level1 / totalOpportunities) * 100).toFixed(0)}%</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-4 bg-white rounded-xl border border-gray-200 border-l-4 border-l-[#8B5CF6] hover:shadow-sm transition-shadow">
                  <div className="w-3 h-3 rounded-full bg-[#8B5CF6]" />
                  <div className="flex-1 flex items-center justify-between">
                    <span className="text-sm font-medium text-black">Niveau 2</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xl font-semibold text-black">{level2}</span>
                      <span className="text-xs text-gray-400">{((level2 / totalOpportunities) * 100).toFixed(0)}%</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-4 bg-white rounded-xl border border-gray-200 border-l-4 border-l-[#0D9488] hover:shadow-sm transition-shadow">
                  <div className="w-3 h-3 rounded-full bg-[#0D9488]" />
                  <div className="flex-1 flex items-center justify-between">
                    <span className="text-sm font-medium text-black">Niveau 3</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xl font-semibold text-black">{level3}</span>
                      <span className="text-xs text-gray-400">{((level3 / totalOpportunities) * 100).toFixed(0)}%</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-4 bg-white rounded-xl border border-gray-200 border-l-4 border-l-[#F59E0B] hover:shadow-sm transition-shadow">
                  <div className="w-3 h-3 rounded-full bg-[#F59E0B]" />
                  <div className="flex-1 flex items-center justify-between">
                    <span className="text-sm font-medium text-black">Niveau 4</span>
                    <div className="flex items-center gap-2">
                      <span className="text-xl font-semibold text-black">{level4}</span>
                      <span className="text-xs text-gray-400">{((level4 / totalOpportunities) * 100).toFixed(0)}%</span>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Pipeline des projets */}
      <div className="mt-6">
        <Card className="border border-black rounded-2xl shadow-sm bg-white">
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-black">Pipeline des projets</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-12">
              <div className="flex gap-8">
                <div
                  className="flex-1 border-l-4 border-l-red-500 pl-6 py-6 bg-red-50/30 rounded-lg"
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, "opportunite")}
                >
                  <h3 className="text-base font-semibold text-black mb-5 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                    Opportunités Reçues
                  </h3>
                  <div className="space-y-3">
                    {projects
                      .filter((p) => p.status === "opportunite")
                      .map((project) => (
                        <div
                          key={project.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, project)}
                          className="p-4 rounded-lg border border-red-300 hover:border-red-400 hover:shadow-md transition-all cursor-move bg-white"
                          onClick={() => openProjectModal(project)}
                        >
                          <div className="flex items-start justify-between mb-3">
                            <h4 className="text-sm font-semibold text-black">{project.title}</h4>
                            <div className="flex gap-2">
                              <button
                                className="px-3 py-1.5 bg-red-500 hover:bg-red-600 text-white rounded-md text-xs font-medium transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleChangeStatus(project)
                                }}
                              >
                                Changer niveau
                              </button>
                              <button
                                className="p-1.5 hover:bg-red-50 rounded-md text-red-500 transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleEditProject(project)
                                }}
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                                  />
                                </svg>
                              </button>
                              <button
                                className="p-1.5 hover:bg-red-50 rounded-md text-red-600 transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openDeleteModal(project) // Changed to pass the project object
                                }}
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                  />
                                </svg>
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-gray-500 mb-2">{project.date}</p>
                          {project.description && (
                            <p className="text-xs text-gray-600 mt-2 pt-2 border-t border-gray-100">
                              {project.description}
                            </p>
                          )}
                        </div>
                      ))}
                  </div>
                </div>

                <div
                  className="flex-1 border-l-4 border-l-red-500 pl-6 py-6 bg-red-50/30 rounded-lg"
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, "rejete")}
                >
                  <h3 className="text-base font-semibold text-black mb-5 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                    Opportunités Rejetées
                  </h3>
                  <div className="space-y-3">
                    {projects
                      .filter((p) => p.status === "rejete")
                      .map((project) => (
                        <div
                          key={project.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, project)}
                          className="p-4 rounded-lg border border-red-300 hover:border-red-400 hover:shadow-md transition-all cursor-move bg-white"
                          onClick={() => openProjectModal(project)}
                        >
                          <div className="flex items-start justify-between mb-3">
                            <h4 className="text-sm font-semibold text-black">{project.title}</h4>
                            <div className="flex gap-2">
                              <button
                                className="px-3 py-1.5 bg-red-500 hover:bg-red-600 text-white rounded-md text-xs font-medium transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleChangeStatus(project)
                                }}
                              >
                                Changer niveau
                              </button>
                              <button
                                className="p-1.5 hover:bg-red-50 rounded-md text-red-500 transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleEditProject(project)
                                }}
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                                  />
                                </svg>
                              </button>
                              <button
                                className="p-1.5 hover:bg-red-50 rounded-md text-red-600 transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openDeleteModal(project) // Changed to pass the project object
                                }}
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                  />
                                </svg>
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-gray-500 mb-2">{project.date}</p>
                          {project.description && (
                            <p className="text-xs text-gray-600 mt-2 pt-2 border-t border-gray-100">
                              {project.description}
                            </p>
                          )}
                          {/* Added history button to Opportunités Rejetées section */}
                          <button
                            onClick={(e) => {
                              e.stopPropagation()
                              setHistoryProject(project)
                              setHistoryModalOpen(true)
                            }}
                            className="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1 mt-2"
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                              />
                            </svg>
                            Historique
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              </div>

              <div className="border-t-4 border-gray-200 my-8"></div>

              {/* Niveau 1 */}
              <div className="flex gap-8">
                <div
                  className="flex-1 border-l-4 border-l-[#3B82F6] pl-6 py-6 bg-[#3B82F60A] rounded-lg"
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, "etude_todo")}
                >
                  <h3 className="text-base font-semibold text-black mb-5 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#3B82F6]" />
                    Niveau 1: À étudier
                  </h3>
                  <div className="space-y-3">
                    {projects
                      .filter((p) => p.status === "etude_todo")
                      .map((project) => (
                        <div
                          key={project.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, project)}
                          className="p-4 rounded-lg border border-[#3B82F6] hover:border-[#3B82F6]/80 hover:shadow-md transition-all cursor-move bg-white"
                          onClick={() => openProjectModal(project)}
                        >
                          <div className="flex items-start justify-between mb-3">
                            <h4 className="text-sm font-semibold text-black">{project.title}</h4>
                            <div className="flex gap-2">
                              <button
                                className="px-3 py-1.5 bg-[#3B82F6] hover:bg-[#3B82F6]/80 text-white rounded-md text-xs font-medium transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleChangeStatus(project)
                                }}
                              >
                                Changer niveau
                              </button>
                              <button
                                className="p-1.5 hover:bg-red-50 rounded-md text-red-600 transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openDeleteModal(project)
                                }}
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                  />
                                </svg>
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-gray-500 mb-2">{project.date}</p>
                          <button
                            className="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1 mt-2"
                            onClick={(e) => {
                              e.stopPropagation()
                              setHistoryProject(project)
                              setHistoryModalOpen(true)
                            }}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                              />
                            </svg>
                            Historique
                          </button>
                        </div>
                      ))}
                  </div>
                </div>

                <div
                  className="flex-1 border-l-4 border-l-[#3B82F6] pl-6 py-6 bg-[#3B82F60A] rounded-lg"
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, "etude_doing")}
                >
                  <h3 className="text-base font-semibold text-black mb-5 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#3B82F6]" />
                    Niveau 1: En cours d'étude
                  </h3>
                  <div className="space-y-3">
                    {projects
                      .filter((p) => p.status === "etude_doing")
                      .map((project) => (
                        <div
                          key={project.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, project)}
                          className="p-4 rounded-lg border border-[#3B82F6] hover:border-[#3B82F6]/80 hover:shadow-md transition-all cursor-move bg-white"
                          onClick={() => openProjectModal(project)}
                        >
                          <div className="flex items-start justify-between mb-3">
                            <h4 className="text-sm font-semibold text-black">{project.title}</h4>
                            <div className="flex gap-2">
                              <button
                                className="px-3 py-1.5 bg-[#3B82F6] hover:bg-[#3B82F6]/80 text-white rounded-md text-xs font-medium transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleChangeStatus(project)
                                }}
                              >
                                Changer niveau
                              </button>
                              <button
                                className="p-1.5 hover:bg-red-50 rounded-md text-red-600 transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openDeleteModal(project)
                                }}
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                  />
                                </svg>
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-gray-500 mb-2">{project.date}</p>
                          <button
                            className="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1 mt-2"
                            onClick={(e) => {
                              e.stopPropagation()
                              setHistoryProject(project)
                              setHistoryModalOpen(true)
                            }}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                              />
                            </svg>
                            Historique
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              </div>

              <div className="border-t-4 border-gray-200 my-8"></div>

              <div className="flex gap-8">
                <div
                  className="flex-1 border-l-4 border-l-[#8B5CF6] pl-6 py-6 bg-[#8B5CF60A] rounded-lg"
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, "retenu")}
                >
                  <h3 className="text-base font-semibold text-black mb-5 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#8B5CF6]" />
                    Niveau 2: Retenu
                  </h3>
                  <div className="space-y-3">
                    {projects
                      .filter((p) => p.status === "retenu")
                      .map((project) => (
                        <div
                          key={project.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, project)}
                          className="p-4 rounded-lg border border-[#8B5CF6] hover:border-[#8B5CF6]/80 hover:shadow-md transition-all cursor-move bg-white"
                          onClick={() => openProjectModal(project)}
                        >
                          <div className="flex items-start justify-between mb-3">
                            <h4 className="text-sm font-semibold text-black">{project.title}</h4>
                            <div className="flex gap-2">
                              <button
                                className="px-3 py-1.5 bg-[#8B5CF6] hover:bg-[#8B5CF6]/80 text-white rounded-md text-xs font-medium transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleChangeStatus(project)
                                }}
                              >
                                Changer niveau
                              </button>
                              <button
                                className="p-1.5 hover:bg-red-50 rounded-md text-red-600 transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openDeleteModal(project)
                                }}
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                  />
                                </svg>
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-gray-500 mb-2">{project.date}</p>
                          <button
                            className="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1 mt-2"
                            onClick={(e) => {
                              e.stopPropagation()
                              setHistoryProject(project)
                              setHistoryModalOpen(true)
                            }}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                              />
                            </svg>
                            Historique
                          </button>
                        </div>
                      ))}
                  </div>
                </div>

                <div
                  className="flex-1 border-l-4 border-l-[#8B5CF6] pl-6 py-6 bg-[#8B5CF60A] rounded-lg"
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, "negociation")}
                >
                  <h3 className="text-base font-semibold text-black mb-5 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#8B5CF6]" />
                    Niveau 2: En négociation
                  </h3>
                  <div className="space-y-3">
                    {projects
                      .filter((p) => p.status === "negociation")
                      .map((project) => (
                        <div
                          key={project.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, project)}
                          className="p-4 rounded-lg border border-[#8B5CF6] hover:border-[#8B5CF6]/80 hover:shadow-md transition-all cursor-move bg-white"
                          onClick={() => openProjectModal(project)}
                        >
                          <div className="flex items-start justify-between mb-3">
                            <h4 className="text-sm font-semibold text-black">{project.title}</h4>
                            <div className="flex gap-2">
                              <button
                                className="px-3 py-1.5 bg-[#8B5CF6] hover:bg-[#8B5CF6]/80 text-white rounded-md text-xs font-medium transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleChangeStatus(project)
                                }}
                              >
                                Changer niveau
                              </button>
                              <button
                                className="p-1.5 hover:bg-red-50 rounded-md text-red-600 transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openDeleteModal(project)
                                }}
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                  />
                                </svg>
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-gray-500 mb-2">{project.date}</p>
                          <button
                            className="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1 mt-2"
                            onClick={(e) => {
                              e.stopPropagation()
                              setHistoryProject(project)
                              setHistoryModalOpen(true)
                            }}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                              />
                            </svg>
                            Historique
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              </div>

              <div className="border-t-4 border-gray-200 my-8"></div>

              <div className="flex gap-8">
                <div
                  className="flex-1 border-l-4 border-l-[#0D9488] pl-6 py-6 bg-[#0D94880A] rounded-lg"
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, "securise")}
                >
                  <h3 className="text-base font-semibold text-black mb-5">Niveau 3: Sécurisé</h3>
                  <div className="space-y-3">
                    {projects
                      .filter((p) => p.status === "securise")
                      .map((project) => (
                        <div
                          key={project.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, project)}
                          className="p-4 rounded-lg border border-[#0D9488] hover:border-[#0D9488]/80 hover:shadow-md transition-all cursor-move bg-white"
                          onClick={() => openProjectModal(project)}
                        >
                          <div className="flex items-start justify-between mb-3">
                            <h4 className="text-sm font-semibold text-black">{project.title}</h4>
                            <div className="flex gap-2">
                              <button
                                className="px-3 py-1.5 bg-[#0D9488] hover:bg-[#0D9488]/80 text-white rounded-md text-xs font-medium transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleChangeStatus(project)
                                }}
                              >
                                Changer niveau
                              </button>
                              <button
                                className="p-1.5 hover:bg-red-50 rounded-md text-red-600 transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openDeleteModal(project)
                                }}
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                  />
                                </svg>
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-gray-500 mb-2">{project.date}</p>
                          <button
                            className="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1 mt-2"
                            onClick={(e) => {
                              e.stopPropagation()
                              setHistoryProject(project)
                              setHistoryModalOpen(true)
                            }}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                              />
                            </svg>
                            Historique
                          </button>
                        </div>
                      ))}
                  </div>
                </div>

                <div
                  className="flex-1 border-l-4 border-l-[#F59E0B] pl-6 py-6 bg-[#F59E0B0A] rounded-lg"
                  onDragOver={handleDragOver}
                  onDrop={(e) => handleDrop(e, "encours")}
                >
                  <h3 className="text-base font-semibold text-black mb-5">Niveau 4: Projet en cours</h3>
                  <div className="space-y-3">
                    {projects
                      .filter((p) => p.status === "encours")
                      .map((project) => (
                        <div
                          key={project.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, project)}
                          className="p-4 rounded-lg border border-[#F59E0B] hover:border-[#F59E0B]/80 hover:shadow-md transition-all cursor-move bg-white"
                          onClick={() => openProjectModal(project)}
                        >
                          <div className="flex items-start justify-between mb-3">
                            <h4 className="text-sm font-semibold text-black">{project.title}</h4>
                            <div className="flex gap-2">
                              <button
                                className="px-3 py-1.5 bg-[#F59E0B] hover:bg-[#F59E0B]/80 text-white rounded-md text-xs font-medium transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  handleChangeStatus(project)
                                }}
                              >
                                Changer niveau
                              </button>
                              <button
                                className="p-1.5 hover:bg-red-50 rounded-md text-red-600 transition-colors"
                                onClick={(e) => {
                                  e.stopPropagation()
                                  openDeleteModal(project)
                                }}
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    strokeWidth={2}
                                    d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                                  />
                                </svg>
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-gray-500 mb-2">{project.date}</p>
                          <button
                            className="text-xs text-blue-600 hover:text-blue-800 font-medium flex items-center gap-1 mt-2"
                            onClick={(e) => {
                              e.stopPropagation()
                              setHistoryProject(project)
                              setHistoryModalOpen(true)
                            }}
                          >
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                              />
                            </svg>
                            Historique
                          </button>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {showDeleteConfirm && projectToDelete && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full border border-black p-6">
            <div className="flex items-center justify-center w-12 h-12 rounded-full bg-red-100 mx-auto mb-4">
              <span className="text-2xl">⚠️</span>
            </div>
            <h3 className="text-lg font-semibold text-black text-center mb-2">Confirmer la suppression</h3>
            <p className="text-sm text-gray-600 text-center mb-6">
              Voulez-vous vraiment supprimer le projet "{projectToDelete.title}" ?
            </p>
            <div className="flex gap-3">
              <Button
                onClick={() => {
                  setShowDeleteConfirm(false)
                  setProjectToDelete(null)
                }}
                className="flex-1 bg-gray-100 text-black hover:bg-gray-200 rounded-xl"
              >
                Annuler
              </Button>
              <Button 
                onClick={confirmDelete} 
                disabled={isDeleting}
                className="flex-1 bg-red-500 text-white hover:bg-red-600 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isDeleting ? "Suppression..." : "Supprimer"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {documentPreviewUrl && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[100] p-6">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-auto border border-black">
            <div className="p-4 border-b border-gray-200 flex items-center justify-between sticky top-0 bg-white">
              <h2 className="text-lg font-semibold text-black">Aperçu du document</h2>
              <button
                onClick={() => setDocumentPreviewUrl(null)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-6">
              <iframe src={documentPreviewUrl} className="w-full h-[70vh] border border-gray-200 rounded-lg" />
            </div>
          </div>
        </div>
      )}

      {newOpportunityModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-black">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-xl font-semibold text-black">Nouvelle opportunité</h2>
              <p className="text-sm text-gray-500 mt-1">Sera automatiquement placée dans Opportunités Reçues</p>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-black mb-2">Quartier *</label>
                <input
                  type="text"
                  value={newOpportunityQuartier}
                  onChange={(e) => {
                    setNewOpportunityQuartier(e.target.value)
                    setNewOpportunityTitle(generateOpportunityName()) // Update title on quartier change
                  }}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black"
                  placeholder="Ex: Anfa"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-black mb-2">Développement *</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={newOpportunityDevType === "gh"}
                      onChange={() => {
                        setNewOpportunityDevType("gh")
                        setNewOpportunityTitle(generateOpportunityName()) // Update title on devType change
                      }}
                      className="w-4 h-4 text-black focus:ring-black"
                    />
                    <span className="text-black">GH</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={newOpportunityDevType === "lot"}
                      onChange={() => {
                        setNewOpportunityDevType("lot")
                        setNewOpportunityTitle(generateOpportunityName()) // Update title on devType change
                      }}
                      className="w-4 h-4 text-black focus:ring-black"
                    />
                    <span className="text-black">Lot</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-black mb-2">Superficie *</label>
                <div className="flex gap-4 mb-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={newOpportunitySuperficieUnit === "m2"}
                      onChange={() => {
                        setNewOpportunitySuperficieUnit("m2")
                        setNewOpportunityTitle(generateOpportunityName()) // Update title on unit change
                      }}
                      className="w-4 h-4 text-black focus:ring-black"
                    />
                    <span className="text-black">m²</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={newOpportunitySuperficieUnit === "hec"}
                      onChange={() => {
                        setNewOpportunitySuperficieUnit("hec")
                        setNewOpportunityTitle(generateOpportunityName()) // Update title on unit change
                      }}
                      className="w-4 h-4 text-black focus:ring-black"
                    />
                    <span className="text-black">Hectare</span>
                  </label>
                </div>
                <input
                  type="text"
                  value={newOpportunitySuperficie}
                  onChange={(e) => {
                    // Allow digits, dots, and spaces for formatting
                    const cleanedValue = e.target.value.replace(/[^0-9.\s]/g, "")
                    setNewOpportunitySuperficie(cleanedValue)
                    setNewOpportunityTitle(generateOpportunityName()) // Update title on superficie change
                  }}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black"
                  placeholder="200.00..."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-black mb-2">Nom de l'opportunité</label>
                <div className="w-full px-4 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-700 font-mono text-sm">
                  {generateOpportunityName() || "Le nom sera généré automatiquement"}
                </div>
              </div>
            </div>
            <div className="p-6 border-t border-gray-200 flex gap-3">
              <Button
                onClick={() => {
                  setNewOpportunityModalOpen(false)
                  setNewOpportunityQuartier("")
                  setNewOpportunityDevType("gh")
                  setNewOpportunitySuperficie("")
                  setNewOpportunitySuperficieUnit("m2")
                  setNewOpportunityTitle("") // Clear the manual title input if it was used
                }}
                className="flex-1 bg-gray-100 text-black hover:bg-gray-200 rounded-xl"
              >
                Annuler
              </Button>
              <LoadingButton
                onClick={saveNewOpportunity}
                disabled={!newOpportunityQuartier || !newOpportunitySuperficie}
                loading={isCreatingOpportunity}
                loadingText="Création..."
                className="flex-1 bg-black text-white hover:bg-gray-800 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Créer
              </LoadingButton>
            </div>
          </div>
        </div>
      )}

      {statusModalOpen && selectedProject && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl border-2 border-black p-6 w-full max-w-md shadow-2xl">
            <h3 className="text-xl font-semibold text-black mb-4">Changer niveau</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Nouveau niveau</label>
                <select
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-black focus:border-black"
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as ProjectStatus)}
                >
                  <option value="">Sélectionner un niveau</option>
                  {getAvailableStatuses(selectedProject.status).map((status) => (
                    <option key={status} value={status}>
                      {STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-3 justify-end">
                <Button
                  variant="outline"
                  onClick={() => {
                    setStatusModalOpen(false)
                    setSelectedProject(null)
                  }}
                  className="border-gray-300 hover:bg-gray-50"
                >
                  Annuler
                </Button>
                <Button
                  onClick={confirmStatusChange}
                  disabled={!newStatus}
                  className="bg-black text-white hover:bg-gray-800 disabled:opacity-50"
                >
                  Suivant
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {reasonModalOpen && pendingStatusChange && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border-2 border-black">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-xl font-semibold text-black">
                {pendingStatusChange.newStatus === "rejete" ? "Rejeter le projet" : "Motif du changement"}
              </h2>
            </div>
            <div className="p-6 space-y-4">
              {pendingStatusChange.newStatus === "rejete" ? (
                <>
                  <div className="space-y-2">
                    <label className="block text-sm font-medium text-black mb-2">Motifs de rejet *</label>
                    {REJECTION_REASONS[pendingStatusChange.oldStatus as keyof typeof REJECTION_REASONS]?.map(
                      (reasonText) => (
                        <label key={reasonText} className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded">
                          <input
                            type="checkbox"
                            checked={selectedReasons.includes(reasonText)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setSelectedReasons([...selectedReasons, reasonText])
                              } else {
                                setSelectedReasons(selectedReasons.filter((r) => r !== reasonText))
                              }
                            }}
                            className="w-4 h-4 text-red-600"
                          />
                          <span className="text-sm text-gray-700">{reasonText}</span>
                        </label>
                      ),
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-black mb-2">Autre raison</label>
                    <textarea
                      value={otherReason}
                      onChange={(e) => setOtherReason(e.target.value)}
                      rows={3}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black"
                      placeholder="Précisez une autre raison..."
                    />
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label className="block text-sm font-medium text-black mb-2">Motif *</label>
                    <textarea
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      rows={4}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black"
                      placeholder="Décrivez la raison du changement..."
                    />
                  </div>
                </>
              )}

              {/* Document upload section */}
              <div>
                <label className="block text-sm font-medium text-black mb-2">
                  Document {pendingStatusChange.newStatus === "securise" ? "(Compromis de vente)" : "(optionnel)"}
                </label>
                <input
                  type="file"
                  accept=".pdf"
                  multiple
                  onChange={(e) => {
                    const files = Array.from(e.target.files || [])
                    setDocuments(files)
                  }}
                  className="w-full text-sm"
                />
              </div>
            </div>
            <div className="p-6 border-t border-gray-200 flex gap-3 justify-end">
              <Button
                variant="outline"
                onClick={() => {
                  setReasonModalOpen(false)
                  setPendingStatusChange(null)
                  setSelectedReasons([])
                  setOtherReason("")
                  setDocuments([])
                }}
              >
                Annuler
              </Button>
              <Button
                onClick={() => {
                  if (pendingStatusChange.newStatus === "rejete") {
                    const finalReason = [...selectedReasons, otherReason].filter(Boolean).join("; ")
                    applyStatusChange(finalReason)
                  } else {
                    applyStatusChange(reason)
                  }
                }}
                disabled={
                  pendingStatusChange.newStatus === "rejete"
                    ? selectedReasons.length === 0 && !otherReason.trim()
                    : !reason.trim()
                }
                className="bg-black text-white hover:bg-gray-800"
              >
                Enregistrer
              </Button>
            </div>
          </div>
        </div>
      )}

      {editModalOpen && selectedProject && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full border border-black">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-xl font-semibold text-black">Modifier le projet</h2>
              <p className="text-sm text-gray-500 mt-1">{selectedProject.title}</p>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-black mb-2">Quartier *</label>
                <input
                  type="text"
                  value={editProjectQuartier}
                  onChange={(e) => {
                    setEditProjectQuartier(e.target.value)
                  }}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black"
                  placeholder="Ex: Anfa"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-black mb-2">Développement *</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={editProjectDevType === "gh"}
                      onChange={() => setEditProjectDevType("gh")}
                      className="w-4 h-4 text-black focus:ring-black"
                    />
                    <span className="text-black">GH</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={editProjectDevType === "lot"}
                      onChange={() => setEditProjectDevType("lot")}
                      className="w-4 h-4 text-black focus:ring-black"
                    />
                    <span className="text-black">Lot</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-black mb-2">Superficie *</label>
                <div className="flex gap-4 mb-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={editProjectSuperficieUnit === "m2"}
                      onChange={() => setEditProjectSuperficieUnit("m2")}
                      className="w-4 h-4 text-black focus:ring-black"
                    />
                    <span className="text-black">m²</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={editProjectSuperficieUnit === "hec"}
                      onChange={() => setEditProjectSuperficieUnit("hec")}
                      className="w-4 h-4 text-black focus:ring-black"
                    />
                    <span className="text-black">Hectare</span>
                  </label>
                </div>
                <input
                  type="text"
                  value={editProjectSuperficie}
                  onChange={(e) => {
                    // Allow digits, dots, and spaces for formatting
                    const cleanedValue = e.target.value.replace(/[^0-9.\s]/g, "")
                    setEditProjectSuperficie(cleanedValue)
                  }}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-black text-black"
                  placeholder="200.00..."
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-black mb-2">Nom du projet (généré automatiquement)</label>
                <div className="w-full px-4 py-2 border border-gray-200 rounded-lg bg-gray-50 text-gray-700 font-mono text-sm">
                  {generateEditProjectName() || "Le nom sera généré automatiquement"}
                </div>
              </div>
            </div>
            <div className="p-6 border-t border-gray-200 flex gap-3">
              <Button
                onClick={() => {
                  setEditModalOpen(false)
                  setEditProjectQuartier("")
                  setEditProjectDevType("gh")
                  setEditProjectSuperficie("")
                  setEditProjectSuperficieUnit("m2")
                  setSelectedProject(null)
                }}
                className="flex-1 bg-gray-100 text-black hover:bg-gray-200 rounded-xl"
              >
                Annuler
              </Button>
              <Button 
                onClick={saveEditedProject} 
                disabled={!editProjectQuartier || !editProjectSuperficie}
                className="flex-1 bg-black text-white hover:bg-gray-800 rounded-xl disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Enregistrer
              </Button>
            </div>
          </div>
        </div>
      )}

      {showHistory && historyProject && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6">
          <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[80vh] overflow-auto border border-black">
            <div className="p-6 border-b border-gray-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <h2 className="text-xl font-semibold text-black">Historique du projet: {historyProject.title}</h2>
              <button
                onClick={() => {
                  setShowHistory(false)
                  setHistoryProject(null)
                }}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="p-6 space-y-6">
              {(() => {
                const projectId = typeof historyProject.id === 'string' ? parseInt(historyProject.id) : historyProject.id
                const history = projectHistories[projectId] || []
                if (history.length === 0) {
                  return <p className="text-center text-gray-500">Aucun historique pour ce projet.</p>
                }
                return history.map((entry) => (
                  <div
                    key={entry.id}
                    className="p-5 rounded-xl border border-gray-200 bg-white shadow-sm hover:shadow-md transition-shadow"
                  >
                    <div className="flex items-center gap-3 mb-4">
                      <span
                        className={`text-sm font-semibold px-3 py-1.5 rounded-lg ${
                          entry.ancien_statut === "opportunite"
                            ? "bg-gray-100 text-gray-700"
                            : entry.ancien_statut === "etude_todo"
                              ? "bg-blue-50 text-blue-700"
                              : entry.ancien_statut === "etude_doing"
                                ? "bg-teal-50 text-teal-700"
                                : entry.ancien_statut === "retenu"
                                  ? "bg-violet-50 text-violet-700"
                                  : entry.ancien_statut === "negociation"
                                    ? "bg-purple-50 text-purple-700"
                                    : entry.ancien_statut === "securise"
                                      ? "bg-green-50 text-green-700"
                                      : entry.ancien_statut === "encours"
                                        ? "bg-orange-50 text-orange-700"
                                        : "bg-red-50 text-red-700"
                        }`}
                      >
                        {STATUS_LABELS[entry.ancien_statut]}
                      </span>
                      <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M13 7l5 5m0 0l-5 5m5-5H6"
                        />
                      </svg>
                      <span
                        className={`text-sm font-semibold px-3 py-1.5 rounded-lg ${
                          entry.nouveau_statut === "opportunite"
                            ? "bg-gray-100 text-gray-700"
                            : entry.nouveau_statut === "etude_todo"
                              ? "bg-blue-100 text-blue-700"
                              : entry.nouveau_statut === "etude_doing"
                                ? "bg-teal-100 text-teal-700"
                                : entry.nouveau_statut === "retenu"
                                  ? "bg-violet-100 text-violet-700"
                                  : entry.nouveau_statut === "negociation"
                                    ? "bg-purple-100 text-purple-700"
                                    : entry.nouveau_statut === "securise"
                                      ? "bg-green-100 text-green-700"
                                      : entry.nouveau_statut === "encours"
                                        ? "bg-orange-100 text-orange-700"
                                        : "bg-red-100 text-red-700"
                        }`}
                      >
                        {STATUS_LABELS[entry.nouveau_statut]}
                      </span>
                      <span className="text-xs text-gray-500 ml-auto">
                        {new Date(entry.date_changement).toLocaleDateString()} à {new Date(entry.date_changement).toLocaleTimeString()}
                      </span>
                    </div>

                    {entry.motif && (
                      <div className="mb-4">
                        <label className="text-xs font-medium text-gray-700 mb-2">Motif</label>
                        <div className="text-sm text-gray-700 bg-gray-50 p-3 rounded-lg border border-gray-200">
                          {formatRetenuMotif(entry.motif, entry.nouveau_statut)}
                        </div>
                      </div>
                    )}

                    {entry.document_path && (() => {
                      // Normaliser les documents : convertir en format [{path, name}, ...]
                      let docList: Array<{path: string; name: string}> = []
                      if (Array.isArray(entry.document_path)) {
                        docList = entry.document_path.map((doc: any) => {
                          if (typeof doc === 'string') {
                            return { path: doc, name: doc.split('/').pop() || 'document.pdf' }
                          } else if (doc && typeof doc === 'object' && doc.path) {
                            return { path: doc.path, name: doc.name || doc.path.split('/').pop() || 'document.pdf' }
                          }
                          return { path: String(doc), name: String(doc).split('/').pop() || 'document.pdf' }
                        })
                      } else if (entry.document_path) {
                        docList = [{ path: entry.document_path, name: entry.document_path.split('/').pop() || 'document.pdf' }]
                      }
                      
                      return docList.length > 0 && (
                      <div>
                          <label className="block text-xs font-medium text-gray-700 mb-2">Documents ({docList.length})</label>
                          <div className="space-y-2">
                            {docList.map((doc, docIndex: number) => (
                              <div key={docIndex} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200">
                          <div className="flex items-center gap-2">
                            <svg
                              className="w-5 h-5 text-blue-500"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z"
                              />
                            </svg>
                                  <span className="text-sm text-gray-700 truncate max-w-xs">{doc.name}</span>
                          </div>
                                <button
                                  onClick={async () => {
                                    try {
                                      // Utiliser l'endpoint backend pour générer l'URL signée MinIO
                                    const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8888/api"
                                    const baseUrl = apiBaseUrl.replace("/api", "")
                                      const response = await fetch(`${baseUrl}/api/projets/documents/preview?document_path=${encodeURIComponent(doc.path)}`)
                                      if (!response.ok) {
                                        throw new Error("Erreur lors de la récupération de l'URL du document")
                                      }
                                      const data = await response.json()
                                      setDocumentPreviewUrl(data.url)
                                    } catch (error) {
                                      console.error("Erreur lors de l'ouverture du document:", error)
                                      showNotification("Erreur lors de l'ouverture du document")
                                    }
                                  }}
                            className="px-3 py-1.5 text-xs bg-blue-500 hover:bg-blue-600 text-white rounded-md transition-colors"
                                  title="Aperçu du document"
                          >
                                  Aperçu
                                </button>
                        </div>
                            ))}
                      </div>
                        </div>
                      )
                    })()}
                  </div>
                ))
              })()}
            </div>
            <div className="p-6 border-t border-gray-200 flex justify-end sticky bottom-0 bg-white">
              <button
                onClick={() => {
                  setShowHistory(false)
                  setHistoryProject(null)
                }}
                className="px-6 py-2 bg-black text-white rounded-xl hover:bg-gray-800 transition-colors"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* History Modal (Used for viewing history in rejected section initially) */}
      {historyModalOpen && historyProject && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6">
          <div className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full border border-black max-h-[90vh] overflow-y-auto scrollbar-hide">
            <div className="p-6 border-b border-gray-200 sticky top-0 bg-white z-10">
              <h2 className="text-xl font-semibold text-black">Historique du projet</h2>
              <p className="text-sm text-gray-500 mt-1">{historyProject.title}</p>
            </div>
            <div className="p-6">
              {(() => {
                const projectId = typeof historyProject.id === 'string' ? parseInt(historyProject.id) : historyProject.id
                const history = projectHistories[projectId] || []
                if (history.length === 0) {
                  return (
                    <div className="text-center py-12">
                      <svg
                        className="w-16 h-16 mx-auto text-gray-300 mb-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                      </svg>
                      <p className="text-gray-500">Aucun historique de changement</p>
                    </div>
                  )
                }
                return (
                  <div className="space-y-4">
                    {history.map((entry, index) => (
                      <div key={entry.id || index} className="border border-gray-200 rounded-xl p-4 hover:shadow-md transition-all">
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <div className="flex items-center gap-2 mb-1">
                            <span
                              className={`text-sm font-semibold px-3 py-1.5 rounded-lg ${
                                  entry.ancien_statut === "opportunite"
                                  ? "bg-gray-100 text-gray-700"
                                    : entry.ancien_statut === "etude_todo"
                                    ? "bg-blue-50 text-blue-700"
                                      : entry.ancien_statut === "etude_doing"
                                      ? "bg-teal-50 text-teal-700"
                                        : entry.ancien_statut === "retenu"
                                        ? "bg-violet-50 text-violet-700"
                                          : entry.ancien_statut === "negociation"
                                          ? "bg-purple-50 text-purple-700"
                                            : entry.ancien_statut === "securise"
                                            ? "bg-green-50 text-green-700"
                                              : entry.ancien_statut === "encours"
                                              ? "bg-orange-50 text-orange-700"
                                              : "bg-red-50 text-red-700"
                              }`}
                            >
                                {STATUS_LABELS[entry.ancien_statut]}
                            </span>
                            <svg
                              className="w-4 h-4 text-gray-400"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M13 7l5 5m0 0l-5 5m5-5H6"
                              />
                            </svg>
                            <span
                              className={`text-sm font-semibold px-3 py-1.5 rounded-lg ${
                                  entry.nouveau_statut === "opportunite"
                                  ? "bg-gray-100 text-gray-700"
                                    : entry.nouveau_statut === "etude_todo"
                                    ? "bg-blue-100 text-blue-700"
                                      : entry.nouveau_statut === "etude_doing"
                                      ? "bg-teal-100 text-teal-700"
                                        : entry.nouveau_statut === "retenu"
                                        ? "bg-violet-100 text-violet-700"
                                          : entry.nouveau_statut === "negociation"
                                          ? "bg-purple-100 text-purple-700"
                                            : entry.nouveau_statut === "securise"
                                            ? "bg-green-100 text-green-700"
                                              : entry.nouveau_statut === "encours"
                                              ? "bg-orange-100 text-orange-700"
                                              : "bg-red-100 text-red-700"
                              }`}
                            >
                                {STATUS_LABELS[entry.nouveau_statut]}
                            </span>
                          </div>
                          <p className="text-xs text-gray-500">
                              {new Date(entry.date_changement).toLocaleDateString()} {new Date(entry.date_changement).toLocaleTimeString()}
                          </p>
                        </div>
                      </div>

                        {entry.motif && (
                        <div className="mb-3">
                          <label className="block text-xs font-medium text-gray-700 mb-2">Motif</label>
                            <div className="text-sm text-gray-600 bg-gray-50 p-3 rounded-lg">
                              {formatRetenuMotif(entry.motif, entry.nouveau_statut)}
                            </div>
                        </div>
                      )}

                        {entry.document_path && (() => {
                          // Normaliser les documents : convertir en format [{path, name}, ...]
                          let docList: Array<{path: string; name: string}> = []
                          if (Array.isArray(entry.document_path)) {
                            docList = entry.document_path.map((doc: any) => {
                              if (typeof doc === 'string') {
                                return { path: doc, name: doc.split('/').pop() || 'document.pdf' }
                              } else if (doc && typeof doc === 'object' && doc.path) {
                                return { path: doc.path, name: doc.name || doc.path.split('/').pop() || 'document.pdf' }
                              }
                              return { path: String(doc), name: String(doc).split('/').pop() || 'document.pdf' }
                            })
                          } else if (entry.document_path) {
                            docList = [{ path: entry.document_path, name: entry.document_path.split('/').pop() || 'document.pdf' }]
                          }
                          
                          return docList.length > 0 && (
                        <div>
                              <label className="block text-xs font-medium text-gray-700 mb-2">Documents ({docList.length})</label>
                              <div className="space-y-2">
                                {docList.map((doc, docIndex: number) => (
                                  <div key={docIndex} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                                    <span className="text-xs text-gray-600 truncate">{doc.name}</span>
                            <button
                                      onClick={async () => {
                                        try {
                                          // Utiliser l'endpoint backend pour générer l'URL signée MinIO
                                        const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8888/api"
                                        const baseUrl = apiBaseUrl.replace("/api", "")
                                          const response = await fetch(`${baseUrl}/api/projets/documents/preview?document_path=${encodeURIComponent(doc.path)}`)
                                          if (!response.ok) {
                                            throw new Error("Erreur lors de la récupération de l'URL du document")
                                          }
                                          const data = await response.json()
                                          setDocumentPreviewUrl(data.url)
                                        } catch (error) {
                                          console.error("Erreur lors de l'ouverture du document:", error)
                                          showNotification("Erreur lors de l'ouverture du document")
                                        }
                                      }}
                              className="px-3 py-1.5 text-xs bg-blue-500 hover:bg-blue-600 text-white rounded-md transition-colors"
                            >
                              Aperçu
                            </button>
                          </div>
                                ))}
                        </div>
                            </div>
                          )
                        })()}
                    </div>
                  ))}
                </div>
              )
              })()}
            </div>
            <div className="p-6 border-t border-gray-200 flex justify-end sticky bottom-0 bg-white">
              <Button
                onClick={() => {
                  setHistoryModalOpen(false)
                  setHistoryProject(null)
                }}
              >
                Fermer
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Added new Retenu dialog modal */}
      {retenuModalOpen && pendingStatusChange && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg border border-gray-300 p-6 w-full max-w-2xl shadow-lg">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-semibold text-black">Passer au statut Retenu</h2>
              <button
                onClick={() => {
                  setRetenuModalOpen(false)
                  setPendingStatusChange(null)
                  setSelectedVendor("")
                  setSelectedIntermediary("")
                  setSelectedNegotiator("")
                  setAvailabilityStatus("Disponible")
                }}
                className="text-gray-400 hover:text-gray-600"
              >
                ✕
              </button>
            </div>

            <div className="space-y-6">
              {/* KPI Metrics Card */}
              <div className="border border-gray-200 rounded-lg p-4 bg-white">
                <h3 className="font-semibold text-sm text-black mb-4">Métriques TRI</h3>
                <div className="grid grid-cols-3 gap-4">
                  <div className="text-center">
                    <p className="text-xs text-gray-500 mb-2">TRI Net Projet</p>
                    <p className="text-lg font-bold text-black">
                      {selectedProject?.tri_net_projet?.toFixed(1) ?? "0"}%
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-xs text-gray-500 mb-2">TRI Net Actionnaires</p>
                    <p className="text-lg font-bold text-black">
                      {selectedProject?.tri_net_actionnaires?.toFixed(1) ?? "0"}%
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-xs text-gray-500 mb-2">TRI Actionnaires après Carried</p>
                    <p className="text-lg font-bold text-black">
                      {selectedProject?.tri_actionnaires_apres_carried?.toFixed(1) ?? "0"}%
                    </p>
                  </div>
                </div>
              </div>

              {/* Profile Assignment Section */}
              <div className="space-y-3">
                <h3 className="font-semibold text-sm text-black">Assignation des profils</h3>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Vendeur</label>
                  <input
                    type="text"
                    placeholder="Saisir le nom du vendeur"
                    value={selectedVendor}
                    onChange={(e) => setSelectedVendor(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-black focus:border-black"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Intermédiaire</label>
                  <input
                    type="text"
                    placeholder="Saisir le nom de l'intermédiaire"
                    value={selectedIntermediary}
                    onChange={(e) => setSelectedIntermediary(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-black focus:border-black"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Négociateur</label>
                  <select
                    value={selectedNegotiator}
                    onChange={(e) => setSelectedNegotiator(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-black focus:border-black"
                  >
                    <option value="">Sélectionner un négociateur</option>
                    <option value="Profile 1">Profile 1</option>
                    <option value="Profile 2">Profile 2</option>
                    <option value="Profile 3">Profile 3</option>
                  </select>
                </div>
              </div>

              {/* Availability Status Section */}
              <div>
                <h3 className="font-semibold text-sm text-black mb-2">Statut de disponibilité</h3>
                <select
                  value={availabilityStatus}
                  onChange={(e) => setAvailabilityStatus(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-black focus:border-black"
                >
                  <option value=" Disponible">Disponible</option>
                  <option value="Indisponibilité Vendeur">Indisponibilité Vendeur</option>
                  <option value="Indisponibilité Négociateur">Indisponibilité Négociateur</option>
                  <option value="Indisponibilité Intermédiaire">Indisponibilité Intermédiaire</option>
                </select>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2 justify-end mt-6 pt-4 border-t border-gray-200">
              <Button
                variant="outline"
                onClick={() => {
                  setRetenuModalOpen(false)
                  setPendingStatusChange(null)
                  setSelectedVendor("")
                  setSelectedIntermediary("")
                  setSelectedNegotiator("")
                  setAvailabilityStatus("Disponible")
                }}
                className="px-4 py-2 text-sm"
              >
                Annuler
              </Button>
              <Button onClick={confirmRetenuStatus} className="px-4 py-2 text-sm bg-black text-white hover:bg-gray-800">
                Confirmer Retenu
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}