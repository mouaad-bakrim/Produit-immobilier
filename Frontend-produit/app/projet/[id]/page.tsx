"use client"

import { useState, useEffect, useMemo } from "react"
import { useParams, useRouter } from "next/navigation"
import {
  fetchFonciers,
  fetchFoncier,
  createFoncier,
  updateFoncier,
  uploadFoncierDocument,
  uploadParcelleCertificate,
  getDocumentPreviewUrl,
  deleteDocument,
  fetchProject,
  type Foncier,
  type Project,
} from "@/lib/api"
import {
  ChevronDown,
  ChevronRight,
  ArrowLeft,
  PanelLeftClose,
  PanelLeftOpen,
  MapPin,
  Box,
  Store,
  Calculator,
  Settings,
  Layers,
  FolderKanban,
  DollarSign,
  Percent,
  Building2,
  FileSpreadsheetIcon,
  TrendingUp,
  BarChart3,
  Users,
  Activity,
  Calendar,
  ExternalLink,
  FileText,
  Trash2,
  Plus,
  Download,
  Save,
  CalendarIcon,
  Eye,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { LoadingButton } from "@/components/ui/loading-button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Calendar as CalendarComponent } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { format } from "date-fns"
import { useLoading } from "@/contexts/loading-context"

type MenuItem = {
  id: string
  label: string
  icon?: any
  children?: MenuItem[]
}

const menuItems: MenuItem[] = [
  { id: "foncier", label: "Foncier", icon: MapPin },
  { id: "programme-volumetrie", label: "Programme et volumétrie", icon: Box },
  { id: "programme-commercial", label: "Programme commercial", icon: Store },
  { id: "calendrier", label: "Calendrier", icon: Calendar },
  {
    id: "hypothese-charge",
    label: "Hypothèse de charge",
    icon: Calculator,
    children: [
      { id: "parametre", label: "Paramètre", icon: Settings },
      { id: "tranche", label: "Tranche", icon: Layers },
      { id: "projet", label: "Projet", icon: FolderKanban },
    ],
  },
  {
    id: "financement",
    label: "Financement",
    icon: DollarSign,
    children: [
      { id: "pourcentage-condition", label: "Pourcentage condition", icon: Percent },
      { id: "structure", label: "Structure", icon: Building2 },
      { id: "calcul-tva", label: "Calcul TVA", icon: FileSpreadsheetIcon },
      { id: "calcul-is", label: "Calcul IS", icon: TrendingUp },
      { id: "simulation", label: "Simulation", icon: BarChart3 },
    ],
  },
  { id: "actionnaire", label: "Actionnaire", icon: Users },
  { id: "kpi-business-plan", label: "KPI Business Plan", icon: Activity },
]

export default function ProjetPage() {
  const params = useParams()
  const router = useRouter()
  const projectId = params.id as string
  const { setLoading } = useLoading()

  // Fonction pour formater les nombres avec espaces pour les milliers et point pour décimales
  const formatNumberWithSpaces = (value: string | number): string => {
    if (!value && value !== 0) return ""
    const numValue = typeof value === "string" ? Number.parseFloat(value.replace(/\s/g, "").replace(/,/g, ".")) : value
    if (isNaN(numValue)) return ""
    // Format: espace pour milliers, point pour décimales (ex: "1 200 000.50")
    return numValue.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, " ")
  }

  // États pour gérer le formatage intelligent (focus/blur) - comme dans le projet de référence
  const [prixAcquisitionRaw, setPrixAcquisitionRaw] = useState<string>("")
  const [prixAcquisitionFocused, setPrixAcquisitionFocused] = useState(false)
  const [prixParM2Raw, setPrixParM2Raw] = useState<string>("")
  const [prixParM2Focused, setPrixParM2Focused] = useState(false)
  const [montantRaw, setMontantRaw] = useState<Record<string, string>>({})
  const [montantFocused, setMontantFocused] = useState<Record<string, boolean>>({})
  
  // États pour les confirmations de suppression
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [deleteConfirmType, setDeleteConfirmType] = useState<"document" | "echeancier" | null>(null)
  const [deleteConfirmData, setDeleteConfirmData] = useState<{
    index?: number
    filePath?: string
    fileName?: string
    echeancierIndex?: number
    parcelleIndex?: number
    fileIndex?: number
  } | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  
  // Fonction pour confirmer la suppression
  const confirmDelete = async () => {
    if (!deleteConfirmData || !deleteConfirmType) return
    
    setIsDeleting(true)
    try {
      if (deleteConfirmType === "document") {
        const { index, filePath, parcelleIndex, fileIndex } = deleteConfirmData
        
        // Si le fichier est déjà uploadé, le supprimer du backend
        if (filePath) {
          try {
            await deleteDocument(filePath)
          } catch (error) {
            console.error("Erreur lors de la suppression du fichier:", error)
            // Continuer même si la suppression échoue (fichier peut ne plus exister)
          }
        }
        
        // Mettre à jour l'état selon le type de document
        if (parcelleIndex !== undefined && fileIndex !== undefined) {
          // Certificat de parcelle
          const newParcelles = [...parcelles]
          newParcelles[parcelleIndex].certificatFiles = newParcelles[parcelleIndex].certificatFiles.filter(
            (_, i) => i !== fileIndex
          )
          setParcelles(newParcelles)
        } else if (index !== undefined) {
          // Plan cadastral ou cahier des charges
          // Vérifier si c'est un fichier uploadé ou en attente
          if (filePath && planCadastralFiles.some(f => f.path === filePath)) {
            setPlanCadastralFiles(planCadastralFiles.filter((_, i) => i !== index))
          } else if (filePath && cahierChargesFiles.some(f => f.path === filePath)) {
            setCahierChargesFiles(cahierChargesFiles.filter((_, i) => i !== index))
          }
        }
      } else if (deleteConfirmType === "echeancier") {
        const { echeancierIndex } = deleteConfirmData
        if (echeancierIndex !== undefined) {
          setEcheanciers(echeanciers.filter((_, i) => i !== echeancierIndex))
        }
      }
    } catch (error) {
      console.error("Erreur lors de la suppression:", error)
      alert("Erreur lors de la suppression")
    } finally {
      setIsDeleting(false)
      setShowDeleteConfirm(false)
      setDeleteConfirmType(null)
      setDeleteConfirmData(null)
    }
  }

  const [activePage, setActivePage] = useState("foncier")
  const [expandedItems, setExpandedItems] = useState<string[]>(["hypothese-charge", "financement"])
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false)
  const [showUserMenu, setShowUserMenu] = useState(false) // Add state for user menu dropdown

  // Fonction pour obtenir l'icône et sa couleur selon la page active
  const activeIcon = useMemo(() => {
    // Trouver l'item actif dans menuItems (y compris les enfants)
    const findMenuItem = (items: MenuItem[], pageId: string): MenuItem | null => {
      for (const item of items) {
        if (item.id === pageId) return item
        if (item.children) {
          const found = findMenuItem(item.children, pageId)
          if (found) return found
        }
      }
      return null
    }

    const activeItem = findMenuItem(menuItems, activePage)
    if (!activeItem || !activeItem.icon) return null

    // Mapping des couleurs pour chaque page (correspond aux couleurs de la sidebar)
    const colorMap: Record<string, string> = {
      "foncier": "text-indigo-500",
      "programme-volumetrie": "text-teal-500",
      "programme-commercial": "text-orange-500",
      "calendrier": "text-blue-500",
      "hypothese-charge": "text-pink-500",
      "parametre": "text-pink-400",
      "tranche": "text-pink-400",
      "projet": "text-pink-400",
      "financement": "text-emerald-500",
      "pourcentage-condition": "text-emerald-400",
      "structure": "text-emerald-400",
      "calcul-tva": "text-emerald-400",
      "calcul-is": "text-emerald-400",
      "simulation": "text-emerald-400",
      "actionnaire": "text-sky-500",
      "kpi-business-plan": "text-purple-500",
    }

    const IconComponent = activeItem.icon
    const iconColor = colorMap[activePage] || "text-gray-600"

    return { IconComponent, iconColor }
  }, [activePage])

  const [tranches, setTranches] = useState<Array<{ id: string; type: "lots" | "construction" | null }>>([
    { id: "1", type: null },
  ])
  // State for tracking lot details per tranche
  const [lotsList, setLotsList] = useState<{ [key: string]: Array<{ etages: number; rdc: string }> }>({})
  const [lotsCount, setLotsCount] = useState<number | null>(null) // State for the number of lots

  const [trancheTypologies, setTrancheTypologies] = useState<{
    [key: string]: { appartement: boolean; bureau: boolean; commerce: boolean; mezzanine: boolean }
  }>({})
  const [trancheSHOBSHON, setTrancheSHOBSHON] = useState<{ [key: string]: "SHOB" | "SHON" | null }>({})
  const [trancheValues, setTrancheValues] = useState<{ [key: string]: any }>({})

  const [foncierData, setFoncierData] = useState({
    googleMapsUrl: "",
    surfaceTotale: "",
    prixAcquisition: "",
    prixParM2: "",
    dateCompromis: undefined as Date | undefined,
    nombreParcelles: 1,
    notes: "",
  })
  
  // État pour suivre quel champ a été modifié en dernier (pour éviter les boucles de calcul)
  const [lastModifiedField, setLastModifiedField] = useState<"prixAcquisition" | "prixParM2" | null>(null)

  // États pour gérer les fichiers depuis le backend
  const [currentFoncierId, setCurrentFoncierId] = useState<number | null>(null)
  const [planCadastralFiles, setPlanCadastralFiles] = useState<Array<{ path: string; name: string }>>([])
  const [planCadastralFilesToUpload, setPlanCadastralFilesToUpload] = useState<File[]>([])
  const [uploadingPlanCadastral, setUploadingPlanCadastral] = useState(false)
  const [loadingFoncier, setLoadingFoncier] = useState(false)
  const [echeanciers, setEcheanciers] = useState<
    Array<{
      id: string
      duree: string
      dateCalculee: Date | undefined
      pourcentage: string
      montant: string
    }>
  >([])
  const [parcelles, setParcelles] = useState<
    Array<{
      id: string | number
      typeSituation: string
      nom: string
      certificatFiles: Array<{ path: string; name: string }>
      certificatFilesToUpload: File[]
    }>
  >([{ id: "1", typeSituation: "", nom: "", certificatFiles: [], certificatFilesToUpload: [] }])
  const [cahierChargesFiles, setCahierChargesFiles] = useState<Array<{ path: string; name: string }>>([])
  const [cahierChargesFilesToUpload, setCahierChargesFilesToUpload] = useState<File[]>([])
  const [uploadingCahierCharges, setUploadingCahierCharges] = useState(false)
  const [previewPdfUrl, setPreviewPdfUrl] = useState<string | null>(null)
  const [previewFileName, setPreviewFileName] = useState<string>("")
  const [showSuccessNotification, setShowSuccessNotification] = useState(false)
  const [currentProject, setCurrentProject] = useState<Project | null>(null)
  const [showGoogleMapsModal, setShowGoogleMapsModal] = useState(false)

  // Charger les données du projet et du foncier au chargement de la page
  useEffect(() => {
    const loadData = async () => {
      if (!projectId) return
      setLoadingFoncier(true)
      try {
        // Charger le projet et le foncier en parallèle
        const [project, fonciers] = await Promise.all([
          fetchProject(Number(projectId)).catch(() => null),
          fetchFonciers(Number(projectId)).catch(() => [])
        ])
        
        if (project) {
          setCurrentProject(project)
        }
        
        // Récupérer la surface depuis le projet si disponible
        let surfaceTotale = ""
        if (project?.superficie) {
          // Convertir hectares en m² si nécessaire
          if (project.unite_superficie === "hec") {
            surfaceTotale = (project.superficie * 10000).toString()
          } else {
            surfaceTotale = project.superficie.toString()
          }
        }
        
        if (fonciers && fonciers.length > 0) {
          const foncier = fonciers[0]
          setCurrentFoncierId(foncier.id || null)
          
          // Si pas de surface dans le projet, utiliser celle du foncier
          if (!surfaceTotale && foncier.surface_m2) {
            surfaceTotale = foncier.surface_m2.toString()
          }
          
          // Charger les données de base
          setFoncierData({
            googleMapsUrl: foncier.google_maps_link || "",
            surfaceTotale: surfaceTotale,
            prixAcquisition: foncier.acquisition?.price_mad?.toString() || "",
            prixParM2: "",
            dateCompromis: foncier.acquisition?.compromis_date ? new Date(foncier.acquisition.compromis_date) : undefined,
            nombreParcelles: foncier.parcels?.length || 1,
            notes: foncier.notes || "",
          })
          
          // Calculer prixParM2 si nécessaire
          const surfaceNum = Number.parseFloat(surfaceTotale)
          if (surfaceNum > 0 && foncier.acquisition?.price_mad) {
            const prixM2 = (foncier.acquisition.price_mad / surfaceNum).toFixed(2)
            setFoncierData(prev => ({ ...prev, prixParM2: prixM2 }))
            setPrixParM2Raw(prixM2)
          }
          
          // Initialiser les valeurs raw pour prix d'acquisition
          if (foncier.acquisition?.price_mad !== undefined && foncier.acquisition.price_mad !== null) {
            setPrixAcquisitionRaw(String(foncier.acquisition.price_mad.toFixed(2)))
          }
          
          // Charger les fichiers plan cadastral - parser JSON si nécessaire
          if (foncier.cadastral_plan_path) {
            let paths: string[] = []
            if (typeof foncier.cadastral_plan_path === 'string') {
              try {
                const parsed = JSON.parse(foncier.cadastral_plan_path)
                paths = Array.isArray(parsed) ? parsed : [parsed]
              } catch {
                paths = [foncier.cadastral_plan_path]
              }
            } else if (Array.isArray(foncier.cadastral_plan_path)) {
              paths = foncier.cadastral_plan_path
            }
            setPlanCadastralFiles(paths.map(path => ({ path, name: path.split('/').pop() || 'document.pdf' })))
          }
          
          // Charger les échéanciers
          if (foncier.acquisition?.echeanciers) {
            const prixAcquisitionValue = foncier.acquisition.price_mad ? Number.parseFloat(String(foncier.acquisition.price_mad)) || 0 : 0
            const newEcheanciers = foncier.acquisition.echeanciers.map((ech: any) => {
              const pourcentage = Number.parseFloat(ech.percentage) || 0
              // Calculer le montant si nécessaire
              let montant = Number.parseFloat(ech.amount_mad) || Number.parseFloat(ech.amount) || 0
              // Si montant est 0 ou manquant mais qu'on a un pourcentage et un prix, calculer
              if ((!montant || montant === 0) && pourcentage > 0 && prixAcquisitionValue > 0) {
                montant = (prixAcquisitionValue * pourcentage) / 100
              }
              return {
                id: ech.id?.toString() || "",
                duree: ech.duration_months?.toString() || "",
                dateCalculee: ech.calculated_date ? new Date(ech.calculated_date) : undefined,
                pourcentage: pourcentage > 0 ? pourcentage.toFixed(2) : "",
                montant: montant > 0 ? montant.toFixed(2) : "",
              }
            })
            setEcheanciers(newEcheanciers)
            
            // Initialiser les valeurs raw pour les montants
            const newMontantRaw: Record<string, string> = {}
            newEcheanciers.forEach((ech) => {
              if (ech.montant) {
                newMontantRaw[ech.id] = ech.montant
              }
            })
            setMontantRaw(newMontantRaw)
          }
          
          // Charger les parcelles
          if (foncier.parcels && foncier.parcels.length > 0) {
            setParcelles(foncier.parcels.map((parc: any) => {
              let certificatPaths: string[] = []
              if (parc.property_certificate_path) {
                if (typeof parc.property_certificate_path === 'string') {
                  try {
                    const parsed = JSON.parse(parc.property_certificate_path)
                    certificatPaths = Array.isArray(parsed) ? parsed : [parsed]
                  } catch {
                    certificatPaths = [parc.property_certificate_path]
                  }
                } else if (Array.isArray(parc.property_certificate_path)) {
                  certificatPaths = parc.property_certificate_path
                }
              }
              
              return {
                id: parc.id || "",
                typeSituation: parc.legal_type || "",
                nom: parc.parcel_reference || "",
                certificatFiles: certificatPaths.map((path: string) => ({ 
                  path, 
                  name: path.split('/').pop() || 'certificate.pdf' 
                })),
                certificatFilesToUpload: [],
              }
            }))
          }
          
          // Charger les fichiers cahier des charges (urbanisme_note_path) - parser JSON si nécessaire
          if (foncier.urbanisme_note_path) {
            let paths: string[] = []
            if (typeof foncier.urbanisme_note_path === 'string') {
              try {
                const parsed = JSON.parse(foncier.urbanisme_note_path)
                paths = Array.isArray(parsed) ? parsed : [parsed]
              } catch {
                paths = [foncier.urbanisme_note_path]
              }
            } else if (Array.isArray(foncier.urbanisme_note_path)) {
              paths = foncier.urbanisme_note_path
            }
            setCahierChargesFiles(paths.map(path => ({ path, name: path.split('/').pop() || 'document.pdf' })))
          }
        } else {
          // Si pas de foncier mais qu'on a une surface du projet, l'afficher quand même
          if (surfaceTotale) {
            setFoncierData(prev => ({
              ...prev,
              surfaceTotale: surfaceTotale,
            }))
          }
        }
      } catch (error) {
        console.error("Erreur lors du chargement des données foncier:", error)
      } finally {
        setLoadingFoncier(false)
      }
    }
    
    loadData()
  }, [projectId])

  // Mettre à jour la surface automatiquement quand currentProject.superficie change
  useEffect(() => {
    if (currentProject?.superficie) {
      let surfaceTotale = ""
      // Convertir hectares en m² si nécessaire
      if (currentProject.unite_superficie === "hec") {
        surfaceTotale = (currentProject.superficie * 10000).toString()
      } else {
        surfaceTotale = currentProject.superficie.toString()
      }
      
      // Toujours prioriser la surface du projet (Acceuil) même si foncier.surface_m2 existe
      setFoncierData(prev => {
        const newData = {
          ...prev,
          surfaceTotale: surfaceTotale,
        }
        
        // Recalculer prixParM2 si prixAcquisition existe
        const surfaceNum = Number.parseFloat(surfaceTotale)
        if (surfaceNum > 0 && prev.prixAcquisition) {
          const prixAcquisitionNum = Number.parseFloat(prev.prixAcquisition.replace(/\s/g, "").replace(/,/g, "."))
          if (prixAcquisitionNum > 0) {
            const prixM2 = (prixAcquisitionNum / surfaceNum).toFixed(2)
            newData.prixParM2 = prixM2
            setPrixParM2Raw(prixM2)
          }
        }
        
        return newData
      })
    }
  }, [currentProject?.superficie, currentProject?.unite_superficie])

  const toggleExpand = (itemId: string) => {
    setExpandedItems((prev) => (prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [...prev, itemId]))
  }

  const toggleTypology = (trancheIndex: number, typology: string) => {
    const key = `tranche-${trancheIndex}`
    const currentTypologies = trancheTypologies[key] || {}
    const newTypologies = { ...currentTypologies, [typology]: !currentTypologies[typology] }

    setTrancheTypologies({ ...trancheTypologies, [key]: newTypologies })

    // Auto-select SHON if no SHON/SHOB choice yet
    if (!trancheSHOBSHON[key]) {
      setTrancheSHOBSHON({ ...trancheSHOBSHON, [key]: "SHON" })
    }
  }

  const renderMenuItem = (item: MenuItem, level = 0) => {
    const isExpanded = expandedItems.includes(item.id)
    const isActive = activePage === item.id
    const hasChildren = item.children && item.children.length > 0

    const IconComponent = item.icon || FolderKanban

    // Mapping des couleurs pour le coin coloré et le mini badge
    const getCornerColor = () => {
      const colorMap: Record<string, string> = {
        "foncier": "bg-indigo-500",
        "programme-volumetrie": "bg-teal-500",
        "programme-commercial": "bg-orange-500",
        "calendrier": "bg-blue-500",
        "hypothese-charge": "bg-pink-500",
        "parametre": "bg-pink-400",
        "tranche": "bg-pink-400",
        "projet": "bg-pink-400",
        "financement": "bg-emerald-500",
        "pourcentage-condition": "bg-emerald-400",
        "structure": "bg-emerald-400",
        "calcul-tva": "bg-emerald-400",
        "calcul-is": "bg-emerald-400",
        "simulation": "bg-emerald-400",
        "actionnaire": "bg-sky-500",
        "kpi-business-plan": "bg-purple-500",
      }
      return colorMap[item.id] || "bg-gray-400"
    }

    // Mapping des couleurs pour le fond coloré très léger (bg-*-50)
    const getLightBackground = () => {
      const bgMap: Record<string, string> = {
        "foncier": "bg-indigo-50",
        "programme-volumetrie": "bg-teal-50",
        "programme-commercial": "bg-orange-50",
        "calendrier": "bg-blue-50",
        "hypothese-charge": "bg-pink-50",
        "parametre": "bg-pink-50",
        "tranche": "bg-pink-50",
        "projet": "bg-pink-50",
        "financement": "bg-emerald-50",
        "pourcentage-condition": "bg-emerald-50",
        "structure": "bg-emerald-50",
        "calcul-tva": "bg-emerald-50",
        "calcul-is": "bg-emerald-50",
        "simulation": "bg-emerald-50",
        "actionnaire": "bg-sky-50",
        "kpi-business-plan": "bg-purple-50",
      }
      return bgMap[item.id] || "bg-gray-50"
    }

    // Mapping des couleurs pour l'effet halo lumineux (intensifié à 60%)
    const getHaloShadow = () => {
      const shadowMap: Record<string, string> = {
        "foncier": "shadow-[0_0_16px_rgba(99,102,241,0.6)]",
        "programme-volumetrie": "shadow-[0_0_16px_rgba(20,184,166,0.6)]",
        "programme-commercial": "shadow-[0_0_16px_rgba(245,158,11,0.6)]",
        "calendrier": "shadow-[0_0_16px_rgba(59,130,246,0.6)]",
        "hypothese-charge": "shadow-[0_0_16px_rgba(236,72,153,0.6)]",
        "parametre": "shadow-[0_0_16px_rgba(244,114,182,0.6)]",
        "tranche": "shadow-[0_0_16px_rgba(244,114,182,0.6)]",
        "projet": "shadow-[0_0_16px_rgba(244,114,182,0.6)]",
        "financement": "shadow-[0_0_16px_rgba(16,185,129,0.6)]",
        "pourcentage-condition": "shadow-[0_0_16px_rgba(52,211,153,0.6)]",
        "structure": "shadow-[0_0_16px_rgba(52,211,153,0.6)]",
        "calcul-tva": "shadow-[0_0_16px_rgba(52,211,153,0.6)]",
        "calcul-is": "shadow-[0_0_16px_rgba(52,211,153,0.6)]",
        "simulation": "shadow-[0_0_16px_rgba(52,211,153,0.6)]",
        "actionnaire": "shadow-[0_0_16px_rgba(14,165,233,0.6)]",
        "kpi-business-plan": "shadow-[0_0_16px_rgba(139,92,246,0.6)]",
      }
      return shadowMap[item.id] || "shadow-[0_0_16px_rgba(156,163,175,0.6)]"
    }

    const getCornerBorderColor = () => {
      const colorMap: Record<string, string> = {
        "foncier": "border-l-indigo-500",
        "programme-volumetrie": "border-l-teal-500",
        "programme-commercial": "border-l-orange-500",
        "calendrier": "border-l-blue-500",
        "hypothese-charge": "border-l-pink-500",
        "parametre": "border-l-pink-400",
        "tranche": "border-l-pink-400",
        "projet": "border-l-pink-400",
        "financement": "border-l-emerald-500",
        "pourcentage-condition": "border-l-emerald-400",
        "structure": "border-l-emerald-400",
        "calcul-tva": "border-l-emerald-400",
        "calcul-is": "border-l-emerald-400",
        "simulation": "border-l-emerald-400",
        "actionnaire": "border-l-sky-500",
        "kpi-business-plan": "border-l-purple-500",
      }
      return colorMap[item.id] || "border-l-gray-400"
    }

    const getItemColors = () => {
      const baseClasses = "text-black"
      const cornerBorderColor = getCornerBorderColor()
      
      // Sous-pages : style réduit avec badge
      if (level > 0) {
        if (isActive) {
          return `${baseClasses} bg-gray-50 font-medium border border-gray-200 hover:bg-gray-100`
        } else {
          return `${baseClasses} bg-white border border-gray-200 hover:bg-gray-50`
        }
      }
      
      // Pages principales : style normal avec coin coloré + mini barre gauche si actif
      const lightBg = getLightBackground()
      const borderClasses = isActive ? `${cornerBorderColor} border-l-[3px]` : ""
      if (isActive) {
        return `${baseClasses} ${lightBg} font-medium border-t border-r border-b border-gray-300 ${borderClasses} hover:opacity-90`
      } else {
        return `${baseClasses} bg-white border border-gray-200 hover:bg-gray-50`
      }
    }

    const cornerColor = getCornerColor()
    const isMainPage = level === 0
    const textSize = isMainPage ? "text-sm" : "text-[11px]"
    const iconSize = isMainPage ? "w-5 h-5" : "w-3.5 h-3.5"
    const padding = isMainPage ? "px-4 py-3" : "px-3 py-2"
    const indent = isMainPage ? "" : "ml-6"

    return (
      <div key={item.id} className={indent}>
        <button
          onClick={() => {
            if (hasChildren) {
              toggleExpand(item.id)
            } else {
              setActivePage(item.id)
            }
          }}
          className={`w-full flex items-center ${
            isSidebarCollapsed ? "justify-center" : "justify-between"
          } ${padding} ${textSize} transition-all duration-200 rounded-lg group relative ${getItemColors()}`}
          title={isSidebarCollapsed ? item.label : ""}
        >
          {/* Coin coloré pour pages principales avec halo lumineux si actif */}
          {isMainPage && (
            <div
              className={`absolute top-0 left-0 ${
                isActive ? "w-3.5 h-3.5" : "w-2 h-2"
              } ${cornerColor} rounded-br-lg transition-all duration-200 ${
                isActive ? getHaloShadow() : ""
              }`}
            />
          )}
          
          {/* Mini badge rond pour sous-pages */}
          {!isMainPage && (
            <div
              className={`absolute left-2 top-1/2 -translate-y-1/2 w-1.5 h-1.5 ${cornerColor} rounded-full`}
            />
          )}

          <span className="flex items-center gap-3 min-w-0 relative z-10">
            {!isMainPage && <span className="w-2" />}
            <IconComponent className={`${iconSize} flex-shrink-0 ${isActive ? "text-black" : "text-gray-600"}`} />
            <span
              className={`transition-all duration-200 whitespace-nowrap overflow-hidden ${
                isSidebarCollapsed ? "w-0 opacity-0" : "w-auto opacity-100"
              }`}
            >
              {item.label}
            </span>
          </span>
          {hasChildren && !isSidebarCollapsed && (
            <span className={`flex-shrink-0 relative z-10 ${isActive ? "text-black" : "text-gray-400"}`}>
              {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </span>
          )}

          {isSidebarCollapsed && (
            <div className="absolute left-full ml-3 px-3 py-2 bg-gray-900 text-white text-xs rounded-lg opacity-0 group-hover:opacity-100 transition-opacity duration-200 whitespace-nowrap pointer-events-none z-50 shadow-lg">
              {item.label}
              <div className="absolute right-full top-1/2 -translate-y-1/2 border-4 border-transparent border-r-gray-900" />
            </div>
          )}
        </button>

        {hasChildren && isExpanded && !isSidebarCollapsed && (
          <div className="mt-1 space-y-1">{item.children!.map((child) => renderMenuItem(child, level + 1))}</div>
        )}
      </div>
    )
  }

  const handleExportExcel = async () => {
    if (!projectId) {
      alert("ID du projet manquant")
      return
    }
    
    try {
      const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8888/api"
      const projectIdNum = Number(projectId)
      if (isNaN(projectIdNum)) {
        throw new Error("ID du projet invalide")
      }
      
      const response = await fetch(`${apiBaseUrl}/projets/${projectIdNum}/fonciers/export-excel`, {
        method: "GET",
      })
      
      if (!response.ok) {
        const errorText = await response.text()
        console.error("Erreur export Excel:", response.status, errorText)
        throw new Error(`Erreur lors de l'export: ${response.status}`)
      }
      
      const blob = await response.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      
      // Récupérer le nom du fichier depuis les headers
      const contentDisposition = response.headers.get("Content-Disposition")
      let filename = "Informations_Projet.xlsx"
      if (contentDisposition) {
        const filenameMatch = contentDisposition.match(/filename="?(.+)"?/)
        if (filenameMatch) {
          filename = filenameMatch[1]
        }
      }
      
      a.download = filename
      document.body.appendChild(a)
      a.click()
      window.URL.revokeObjectURL(url)
      document.body.removeChild(a)
      
      setShowSuccessNotification(true)
      setTimeout(() => setShowSuccessNotification(false), 3000)
    } catch (error: any) {
      console.error("Erreur export Excel:", error)
      alert(error.message || "Impossible d'exporter le fichier Excel")
    }
  }

  const renderContent = () => {
    switch (activePage) {
      case "foncier":
        return (
          <div className="space-y-6">
            {/* Success Notification */}
            {showSuccessNotification && (
              <div className="fixed top-6 right-6 bg-green-500 text-white px-6 py-3 rounded-lg shadow-lg z-50 animate-in fade-in slide-in-from-top-5">
                Foncier enregistré avec succès
              </div>
            )}

            {/* Header */}
            <div className="flex justify-between items-center">
              <h1 className="text-2xl font-semibold text-black">Foncier</h1>
              <Button 
                onClick={handleExportExcel}
                className="bg-teal-600 hover:bg-teal-700 text-white shadow-sm"
              >
                <FileSpreadsheetIcon className="w-4 h-4 mr-2" />
                Exporter en Excel
              </Button>
            </div>

            {/* Section 1 - Lien Google Maps + Informations foncières */}
            <Card className="border border-black">
              <CardHeader>
                <CardTitle className="text-base font-medium text-black flex items-center gap-2">
                  <FileText className="w-5 h-5 text-teal-600" />
                  Informations foncières
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="md:col-span-2 space-y-3">
                    <Label htmlFor="googleMaps" className="text-sm font-medium text-black">
                      Lien Google Maps
                    </Label>
                    <Input
                      id="googleMaps"
                      type="url"
                      placeholder="https://google.maps"
                      value={foncierData.googleMapsUrl}
                      onChange={(e) => setFoncierData({ ...foncierData, googleMapsUrl: e.target.value })}
                      className="border-gray-300"
                    />
                  </div>
                  <div className="flex items-center justify-center bg-gradient-to-br from-teal-50 to-blue-50 rounded-lg p-4">
                    {foncierData.googleMapsUrl && foncierData.googleMapsUrl.trim().length > 0 ? (
                      <Button
                        onClick={() => {
                          const url = foncierData.googleMapsUrl.startsWith("http")
                            ? foncierData.googleMapsUrl
                            : `https://${foncierData.googleMapsUrl}`;
                          window.open(url, "_blank", "noopener,noreferrer");
                        }}
                        className="bg-teal-600 hover:bg-teal-700 text-white shadow-md hover:shadow-lg transition-all duration-200 flex flex-col items-center gap-2 p-4 h-auto"
                        title="Ouvrir dans Google Maps"
                      >
                        <MapPin className="w-12 h-12" />
                        <span className="text-xs font-medium">Voir sur la carte</span>
                      </Button>
                    ) : (
                      <MapPin className="w-12 h-12 text-teal-600" />
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-gray-200">
                  <div className="space-y-3">
                    <Label className="text-sm font-medium text-black">Plan cadastral</Label>
                    <div className={`rounded-lg p-4 text-center transition-colors ${
                      (planCadastralFiles.length > 0 || planCadastralFilesToUpload.length > 0)
                        ? "border border-dashed border-gray-200 hover:border-gray-300"
                        : "border-2 border-dashed border-gray-300 hover:border-gray-400"
                    }`}>
                      <input
                        type="file"
                        accept="application/pdf"
                        multiple
                        onChange={async (e) => {
                          if (e.target.files && currentFoncierId && projectId) {
                            const newFiles = Array.from(e.target.files)
                            setUploadingPlanCadastral(true)
                            try {
                              const uploadedFiles: Array<{ path: string; name: string }> = []
                              for (const file of newFiles) {
                                const result = await uploadFoncierDocument(
                                  Number(projectId),
                                  currentFoncierId,
                                  file,
                                  "cadastral_plan",
                                  false
                                )
                                uploadedFiles.push({ path: result.document_path, name: result.original_filename })
                              }
                              // Mettre à jour l'état une seule fois avec tous les fichiers
                              if (uploadedFiles.length > 0) {
                                setPlanCadastralFiles(prev => [...prev, ...uploadedFiles])
                              }
                            } catch (error) {
                              console.error("Erreur lors de l'upload:", error)
                              alert("Erreur lors de l'upload du fichier")
                            } finally {
                              setUploadingPlanCadastral(false)
                            }
                          } else if (e.target.files) {
                            // Si pas encore de foncier, garder les fichiers pour upload après création
                            const newFiles = Array.from(e.target.files)
                            setPlanCadastralFilesToUpload(prev => [...prev, ...newFiles])
                          }
                        }}
                        className="hidden"
                        id="planCadastral"
                      />
                      <label
                        htmlFor="planCadastral"
                        className={`cursor-pointer flex flex-col items-center gap-2 transition-colors ${
                          (planCadastralFiles.length > 0 || planCadastralFilesToUpload.length > 0)
                            ? "text-gray-500 hover:text-gray-700"
                            : "text-gray-600 hover:text-gray-800"
                        }`}
                      >
                        <Plus className={`${(planCadastralFiles.length > 0 || planCadastralFilesToUpload.length > 0) ? "w-5 h-5" : "w-6 h-6"}`} />
                        <span className="text-sm">
                          {(planCadastralFiles.length > 0 || planCadastralFilesToUpload.length > 0) ? "Ajouter un autre PDF" : "Ajouter PDF"}
                        </span>
                      </label>
                    </div>
                    {uploadingPlanCadastral && <p className="text-sm text-blue-500">Upload en cours...</p>}
                  </div>

                  <div className="flex items-center justify-center border border-gray-200 rounded-lg p-6">
                    <div className="text-center">
                      <p className="text-sm text-gray-600 mb-1">Surface totale du terrain</p>
                      <p className="text-2xl font-semibold text-black">
                        {foncierData.surfaceTotale
                          ? formatNumberWithSpaces(foncierData.surfaceTotale)
                          : "0.00"}
                        {" m²"}
                      </p>
                    </div>
                  </div>
                </div>

                {(planCadastralFiles.length > 0 || planCadastralFilesToUpload.length > 0) && (
                  <div className="grid grid-cols-2 gap-4 pt-2">
                    {planCadastralFiles.map((file, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200"
                      >
                        <span className="text-sm text-black truncate">{file.name}</span>
                        <div className="flex gap-1 flex-shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              try {
                                const url = await getDocumentPreviewUrl(file.path)
                                setPreviewPdfUrl(url)
                                setPreviewFileName(file.name)
                              } catch (error) {
                                console.error("Erreur lors de l'ouverture du document:", error)
                                alert("Erreur lors de l'ouverture du document")
                              }
                            }}
                            className="text-blue-500 border-blue-500 hover:bg-blue-50 text-xs px-2 py-1 h-auto"
                          >
                            Aperçu
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setDeleteConfirmType("document")
                              setDeleteConfirmData({ index, filePath: file.path, fileName: file.name })
                              setShowDeleteConfirm(true)
                            }}
                            className="px-2 py-1 h-auto"
                          >
                            <Trash2 className="w-3 h-3 text-red-500" />
                          </Button>
                        </div>
                      </div>
                    ))}
                    {planCadastralFilesToUpload.map((file, index) => (
                      <div
                        key={`upload-${index}`}
                        className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200"
                      >
                        <span className="text-sm text-black truncate">{file.name}</span>
                        <div className="flex gap-1 flex-shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              const url = URL.createObjectURL(file)
                              setPreviewPdfUrl(url)
                              setPreviewFileName(file.name)
                            }}
                            className="text-blue-500 border-blue-500 hover:bg-blue-50 text-xs px-2 py-1 h-auto"
                          >
                            Aperçu
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setPlanCadastralFilesToUpload(planCadastralFilesToUpload.filter((_, i) => i !== index))
                            }}
                            className="px-2 py-1 h-auto"
                          >
                            <Trash2 className="w-3 h-3 text-red-500" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-2 border-violet-600">
              <CardHeader>
                <CardTitle className="text-base font-medium text-black flex items-center gap-2">
                  <CalendarIcon className="w-5 h-5 text-violet-600" />
                  Échéancier
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="prix" className="text-sm font-medium text-black">
                      Prix d'acquisition (MAD) <span className="text-red-500">*</span>
                    </Label>
                    <Input
                      id="prix"
                      type="text"
                      inputMode="decimal"
                      placeholder="0.00"
                      value={
                        prixAcquisitionFocused
                          ? prixAcquisitionRaw
                          : foncierData.prixAcquisition
                          ? formatNumberWithSpaces(foncierData.prixAcquisition)
                          : ""
                      }
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\s/g, "").replace(/,/g, ".")
                        setPrixAcquisitionRaw(raw)
                        setLastModifiedField("prixAcquisition")
                        
                        const numeric = Number.parseFloat(raw)
                        if (!isNaN(numeric)) {
                          setFoncierData((prev) => {
                            const surface = Number.parseFloat(prev.surfaceTotale.replace(/\s/g, "").replace(/,/g, "."))
                            const prixM2 = surface > 0 ? (numeric / surface).toFixed(2) : prev.prixParM2
                            return { ...prev, prixAcquisition: numeric.toFixed(2), prixParM2: prixM2 }
                          })
                          
                          // Recalculate all montants in echeanciers based on percentage
                          setEcheanciers(
                            echeanciers.map((ech) => ({
                              ...ech,
                              montant:
                                ech.pourcentage
                                  ? ((numeric * Number.parseFloat(ech.pourcentage.replace(/\s/g, "").replace(/,/g, "."))) / 100).toFixed(2)
                                  : ech.montant,
                            })),
                          )
                        } else if (raw === "") {
                          setFoncierData((prev) => ({ ...prev, prixAcquisition: "" }))
                        }
                      }}
                      onFocus={() => {
                        setPrixAcquisitionFocused(true)
                        const numValue = Number.parseFloat(foncierData.prixAcquisition.replace(/\s/g, "").replace(/,/g, "."))
                        if (!isNaN(numValue)) {
                          setPrixAcquisitionRaw(numValue.toString())
                        }
                      }}
                      onBlur={() => {
                        setPrixAcquisitionFocused(false)
                        const numValue = Number.parseFloat(prixAcquisitionRaw.replace(/\s/g, "").replace(/,/g, "."))
                        if (!isNaN(numValue)) {
                          setPrixAcquisitionRaw(numValue.toFixed(2))
                          setFoncierData((prev) => {
                            const surface = Number.parseFloat(prev.surfaceTotale.replace(/\s/g, "").replace(/,/g, "."))
                            const prixM2 = surface > 0 ? (numValue / surface).toFixed(2) : prev.prixParM2
                            return { ...prev, prixAcquisition: numValue.toFixed(2), prixParM2: prixM2 }
                          })
                        } else if (prixAcquisitionRaw === "") {
                          setFoncierData((prev) => ({ ...prev, prixAcquisition: "" }))
                        }
                      }}
                      required
                      className="border-gray-300"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="prixM2" className="text-sm font-medium text-black">
                      Prix par m² (MAD/m²)
                    </Label>
                    <Input
                      id="prixM2"
                      type="text"
                      inputMode="decimal"
                      placeholder="Saisir le prix"
                      value={
                        prixParM2Focused
                          ? prixParM2Raw
                          : foncierData.prixParM2
                          ? formatNumberWithSpaces(foncierData.prixParM2)
                          : ""
                      }
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\s/g, "").replace(/,/g, ".")
                        setPrixParM2Raw(raw)
                        setLastModifiedField("prixParM2")
                        
                        const numeric = Number.parseFloat(raw)
                        if (!isNaN(numeric)) {
                          const surface = Number.parseFloat(foncierData.surfaceTotale.replace(/\s/g, "").replace(/,/g, "."))
                          const prix = surface > 0 ? (numeric * surface).toFixed(2) : foncierData.prixAcquisition
                          setFoncierData((prev) => ({ ...prev, prixParM2: numeric.toFixed(2), prixAcquisition: prix }))
                          
                          // Recalculate all montants in echeanciers based on percentage
                          if (prix && surface > 0) {
                            const prixNum = Number.parseFloat(prix.replace(/\s/g, "").replace(/,/g, "."))
                            if (!isNaN(prixNum)) {
                              setEcheanciers(
                                echeanciers.map((ech) => ({
                                  ...ech,
                                  montant:
                                    ech.pourcentage
                                      ? ((prixNum * Number.parseFloat(ech.pourcentage.replace(/\s/g, "").replace(/,/g, "."))) / 100).toFixed(2)
                                      : ech.montant,
                                })),
                              )
                            }
                          }
                        } else if (raw === "") {
                          setFoncierData((prev) => ({ ...prev, prixParM2: "" }))
                        }
                      }}
                      onFocus={() => {
                        setPrixParM2Focused(true)
                        const numValue = Number.parseFloat(foncierData.prixParM2.replace(/\s/g, "").replace(/,/g, "."))
                        if (!isNaN(numValue)) {
                          setPrixParM2Raw(numValue.toString())
                        }
                      }}
                      onBlur={() => {
                        setPrixParM2Focused(false)
                        const numValue = Number.parseFloat(prixParM2Raw.replace(/\s/g, "").replace(/,/g, "."))
                        if (!isNaN(numValue)) {
                          setPrixParM2Raw(numValue.toFixed(2))
                          const surface = Number.parseFloat(foncierData.surfaceTotale.replace(/\s/g, "").replace(/,/g, "."))
                          const prix = surface > 0 ? (numValue * surface).toFixed(2) : foncierData.prixAcquisition
                          setFoncierData((prev) => ({ ...prev, prixParM2: numValue.toFixed(2), prixAcquisition: prix }))
                          
                          // Recalculate all montants in echeanciers based on percentage
                          if (prix && surface > 0) {
                            const prixNum = Number.parseFloat(prix.replace(/\s/g, "").replace(/,/g, "."))
                            if (!isNaN(prixNum)) {
                              setEcheanciers(
                                echeanciers.map((ech) => ({
                                  ...ech,
                                  montant:
                                    ech.pourcentage
                                      ? ((prixNum * Number.parseFloat(ech.pourcentage.replace(/\s/g, "").replace(/,/g, "."))) / 100).toFixed(2)
                                      : ech.montant,
                                })),
                              )
                            }
                          }
                        } else if (prixParM2Raw === "") {
                          setFoncierData((prev) => ({ ...prev, prixParM2: "" }))
                        }
                      }}
                      className="border-gray-300"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium text-black">Date de compromis</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className="w-full justify-start text-left font-normal border-gray-300 bg-white"
                        >
                          <CalendarIcon className="mr-2 h-4 w-4" />
                          {foncierData.dateCompromis ? (
                            format(foncierData.dateCompromis, "dd/MM/yyyy")
                          ) : (
                            <span className="text-gray-500">Sélectionner</span>
                          )}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0">
                        <CalendarComponent
                          mode="single"
                          selected={foncierData.dateCompromis}
                          onSelect={(date) => {
                            setFoncierData({ ...foncierData, dateCompromis: date })
                            // Recalculate all dates in echeanciers
                            setEcheanciers(
                              echeanciers.map((ech) => {
                                if (ech.duree && date) {
                                  const calculatedDate = new Date(date)
                                  calculatedDate.setMonth(calculatedDate.getMonth() + Number.parseInt(ech.duree))
                                  return { ...ech, dateCalculee: calculatedDate }
                                }
                                return ech
                              }),
                            )
                          }}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>

                <div className="space-y-4">
                  {echeanciers.map((ech, index) => (
                    <div
                      key={ech.id}
                      className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 p-4 border border-black rounded-lg relative"
                    >
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setDeleteConfirmType("echeancier")
                          setDeleteConfirmData({ echeancierIndex: index })
                          setShowDeleteConfirm(true)
                        }}
                        className="absolute top-2 right-2"
                      >
                        <Trash2 className="w-4 h-4 text-red-500" />
                      </Button>

                      <div className="space-y-2">
                        <Label className="text-sm font-medium text-black">
                          Durée (mois) <span className="text-red-500">*</span>
                        </Label>
                        <Input
                          type="number"
                          placeholder="0"
                          value={ech.duree}
                          onChange={(e) => {
                            const duree = e.target.value
                            const updated = [...echeanciers]
                            updated[index].duree = duree

                            // Auto-calculate date from compromis date + duration
                            if (foncierData.dateCompromis && duree) {
                              const calculatedDate = new Date(foncierData.dateCompromis)
                              calculatedDate.setMonth(calculatedDate.getMonth() + Number.parseInt(duree))
                              updated[index].dateCalculee = calculatedDate
                            }

                            setEcheanciers(updated)
                          }}
                          required
                          className="border-gray-300"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label className="text-sm font-medium text-black">Date calculée</Label>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              className="w-full justify-start text-left font-normal border-gray-300 bg-transparent"
                            >
                              <Calendar className="mr-2 h-4 w-4" />
                              {ech.dateCalculee ? (
                                format(ech.dateCalculee, "dd/MM/yyyy")
                              ) : (
                                <span className="text-gray-500">Auto ou sélectionner</span>
                              )}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0">
                            <CalendarComponent
                              mode="single"
                              selected={ech.dateCalculee}
                              onSelect={(date) => {
                                const updated = [...echeanciers]
                                updated[index].dateCalculee = date
                                setEcheanciers(updated)
                              }}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </div>

                      <div className="space-y-2">
                        <Label className="text-sm font-medium text-black">
                          Pourcentage (%) <span className="text-red-500">*</span>
                        </Label>
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="0"
                          value={ech.pourcentage}
                          onChange={(e) => {
                            const pourcentage = e.target.value
                            const updated = [...echeanciers]
                            updated[index].pourcentage = pourcentage

                            // Auto-calculate montant from percentage
                            if (foncierData.prixAcquisition && pourcentage) {
                              const prix = Number.parseFloat(foncierData.prixAcquisition.replace(/\s/g, "").replace(/,/g, "."))
                              const montant = (prix * Number.parseFloat(pourcentage)) / 100
                              updated[index].montant = montant.toFixed(2)
                            }

                            setEcheanciers(updated)
                          }}
                          required
                          className="border-gray-300"
                        />
                      </div>

                      <div className="space-y-2">
                        <Label className="text-sm font-medium text-black">
                          Montant (MAD) <span className="text-red-500">*</span>
                        </Label>
                        <Input
                          type="text"
                          inputMode="decimal"
                          placeholder="0.00"
                          value={
                            montantFocused[ech.id]
                              ? montantRaw[ech.id] || ""
                              : ech.montant
                              ? formatNumberWithSpaces(ech.montant)
                              : ""
                          }
                          onChange={(e) => {
                            const raw = e.target.value.replace(/\s/g, "").replace(/,/g, ".")
                            setMontantRaw((prev) => ({ ...prev, [ech.id]: raw }))
                            
                            const numeric = Number.parseFloat(raw)
                            const updated = [...echeanciers]
                            if (!isNaN(numeric)) {
                              updated[index].montant = numeric.toFixed(2)
                              
                              // Auto-calculate percentage from montant
                              if (foncierData.prixAcquisition) {
                                const prix = Number.parseFloat(foncierData.prixAcquisition.replace(/\s/g, "").replace(/,/g, "."))
                                if (prix > 0) {
                                  const pourcentage = (numeric / prix) * 100
                                  updated[index].pourcentage = pourcentage.toFixed(2)
                                }
                              }
                            } else if (raw === "") {
                              updated[index].montant = ""
                              updated[index].pourcentage = ""
                            }
                            
                            setEcheanciers(updated)
                          }}
                          onFocus={() => {
                            setMontantFocused((prev) => ({ ...prev, [ech.id]: true }))
                            const numValue = Number.parseFloat(ech.montant.replace(/\s/g, "").replace(/,/g, "."))
                            if (!isNaN(numValue)) {
                              setMontantRaw((prev) => ({ ...prev, [ech.id]: numValue.toString() }))
                            }
                          }}
                          onBlur={() => {
                            setMontantFocused((prev) => ({ ...prev, [ech.id]: false }))
                            const rawValue = montantRaw[ech.id] || ""
                            const numValue = Number.parseFloat(rawValue.replace(/\s/g, "").replace(/,/g, "."))
                            if (!isNaN(numValue)) {
                              setMontantRaw((prev) => ({ ...prev, [ech.id]: numValue.toFixed(2) }))
                              const updated = [...echeanciers]
                              updated[index].montant = numValue.toFixed(2)
                              
                              // Auto-calculate percentage from montant
                              if (foncierData.prixAcquisition) {
                                const prix = Number.parseFloat(foncierData.prixAcquisition.replace(/\s/g, "").replace(/,/g, "."))
                                if (prix > 0) {
                                  const pourcentage = (numValue / prix) * 100
                                  updated[index].pourcentage = pourcentage.toFixed(2)
                                }
                              }
                              
                              setEcheanciers(updated)
                            }
                          }}
                          required
                          className="border-gray-300"
                        />
                      </div>
                    </div>
                  ))}

                  <div className="flex items-center justify-end">
                    <Button
                      onClick={() => {
                        const newId = Date.now().toString()
                        setEcheanciers([
                          ...echeanciers,
                          { id: newId, duree: "", dateCalculee: undefined, pourcentage: "", montant: "" },
                        ])
                      }}
                      size="sm"
                      className="bg-violet-500 hover:bg-violet-600 text-white shadow-sm"
                    >
                      <Plus className="w-4 h-4 mr-1" />
                      Ajouter échéancier
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Section - Type de situation juridique et Certificat */}
            <Card className="border border-black bg-white">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base font-medium text-black flex items-center gap-2">
                    <FileText className="w-5 h-5 text-teal-600" />
                    Type de situation juridique
                  </CardTitle>
                  <div className="flex items-center gap-3">
                    <Label className="text-sm font-medium text-black whitespace-nowrap">Nombre de parcelles</Label>
                    <Input
                      type="number"
                      min="1"
                      max="5"
                      value={foncierData.nombreParcelles}
                      onChange={(e) => {
                        const nb = Math.min(5, Math.max(1, Number.parseInt(e.target.value) || 1))
                        setFoncierData({ ...foncierData, nombreParcelles: nb })
                        if (nb < parcelles.length) {
                          setParcelles(parcelles.slice(0, nb))
                        } else {
                          const newParcelles = [...parcelles]
                          for (let i = parcelles.length; i < nb; i++) {
                            newParcelles.push({ id: `${i + 1}`, typeSituation: "", nom: "", certificatFiles: [], certificatFilesToUpload: [] })
                          }
                          setParcelles(newParcelles)
                        }
                      }}
                      className="w-20 border-gray-300"
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                {parcelles.map((parcelle, index) => (
                  <div key={parcelle.id} className="space-y-4">
                    {index > 0 && <div className="border-t border-gray-200" />}
                    <h4 className="text-sm font-medium text-black">Parcelle {index + 1}</h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="space-y-2">
                        <div className="flex items-end">
                          <div className="space-y-2 flex-1">
                            <Label className="text-sm font-medium text-black">Type de situation</Label>
                            <Select
                              value={parcelle.typeSituation}
                              onValueChange={(value) => {
                                const newParcelles = [...parcelles]
                                newParcelles[index].typeSituation = value
                                setParcelles(newParcelles)
                              }}
                            >
                              <SelectTrigger className="border-gray-300">
                                <SelectValue placeholder="Sélectionner" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="titre-foncier">Titre foncier</SelectItem>
                                <SelectItem value="moulkia">Moulkia</SelectItem>
                                <SelectItem value="requisition">Requisition</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2 w-40 ml-2 mr-96">
                            <Label className="text-sm font-medium text-black">Nom</Label>
                            <Input
                              type="text"
                              value={parcelle.nom}
                              onChange={(e) => {
                                const newParcelles = [...parcelles]
                                newParcelles[index].nom = e.target.value
                                setParcelles(newParcelles)
                              }}
                              placeholder="nom"
                              className="border-gray-300 text-sm"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label className="text-sm font-medium text-black">Certificat de propriété</Label>
                        <div className={`rounded-lg p-4 text-center transition-colors ${
                          ((parcelle.certificatFiles?.length || 0) > 0 || (parcelle.certificatFilesToUpload?.length || 0) > 0)
                            ? "border border-dashed border-gray-200 hover:border-gray-300"
                            : "border-2 border-dashed border-gray-300 hover:border-gray-400"
                        }`}>
                          <input
                            type="file"
                            accept="application/pdf"
                            multiple
                            onChange={async (e) => {
                              if (e.target.files && currentFoncierId && projectId && parcelle.id && typeof parcelle.id === 'number') {
                                const newFiles = Array.from(e.target.files)
                                setUploadingPlanCadastral(true)
                                try {
                                  const uploadedFiles: Array<{ path: string; name: string }> = []
                                  for (const file of newFiles) {
                                    const result = await uploadParcelleCertificate(
                                      Number(projectId),
                                      currentFoncierId,
                                      parcelle.id,
                                      file,
                                      false
                                    )
                                    uploadedFiles.push({ path: result.document_path, name: result.original_filename })
                                  }
                                  // Mettre à jour l'état une seule fois avec tous les fichiers
                                  if (uploadedFiles.length > 0) {
                                    const newParcelles = [...parcelles]
                                    newParcelles[index].certificatFiles = [
                                      ...(newParcelles[index].certificatFiles || []),
                                      ...uploadedFiles
                                    ]
                                    setParcelles(newParcelles)
                                  }
                                } catch (error) {
                                  console.error("Erreur lors de l'upload:", error)
                                  alert("Erreur lors de l'upload du fichier")
                                } finally {
                                  setUploadingPlanCadastral(false)
                                }
                              } else if (e.target.files) {
                                // Si pas encore de foncier, garder les fichiers pour upload après création
                                const newFiles = Array.from(e.target.files)
                                const newParcelles = [...parcelles]
                                newParcelles[index].certificatFilesToUpload = [
                                  ...(newParcelles[index].certificatFilesToUpload || []),
                                  ...newFiles,
                                ]
                                setParcelles(newParcelles)
                              }
                            }}
                            className="hidden"
                            id={`certificat-${index}`}
                          />
                          <label
                            htmlFor={`certificat-${index}`}
                            className={`cursor-pointer flex flex-col items-center gap-2 transition-colors ${
                              ((parcelle.certificatFiles?.length || 0) > 0 || (parcelle.certificatFilesToUpload?.length || 0) > 0)
                                ? "text-gray-500 hover:text-gray-700"
                                : "text-gray-600 hover:text-gray-800"
                            }`}
                          >
                            <Plus className={`${((parcelle.certificatFiles?.length || 0) > 0 || (parcelle.certificatFilesToUpload?.length || 0) > 0) ? "w-5 h-5" : "w-6 h-6"}`} />
                            <span className="text-sm">
                              {((parcelle.certificatFiles?.length || 0) > 0 || (parcelle.certificatFilesToUpload?.length || 0) > 0) ? "Ajouter un autre PDF" : "Ajouter PDF"}
                            </span>
                          </label>
                        </div>
                      </div>
                    </div>

                    {((parcelle.certificatFiles?.length || 0) > 0 || (parcelle.certificatFilesToUpload?.length || 0) > 0) && (
                      <div className="grid grid-cols-2 gap-4 mt-4">
                        {parcelle.certificatFiles.map((file, fileIndex) => (
                          <div
                            key={fileIndex}
                            className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200"
                          >
                            <span className="text-sm text-black truncate">{file.name}</span>
                            <div className="flex gap-1 flex-shrink-0">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={async () => {
                                  try {
                                    const url = await getDocumentPreviewUrl(file.path)
                                    setPreviewPdfUrl(url)
                                    setPreviewFileName(file.name)
                                  } catch (error) {
                                    console.error("Erreur lors de l'ouverture du document:", error)
                                    alert("Erreur lors de l'ouverture du document")
                                  }
                                }}
                                className="text-blue-500 border-blue-500 hover:bg-blue-50 text-xs px-2 py-1 h-auto"
                              >
                                Aperçu
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setDeleteConfirmType("document")
                                  setDeleteConfirmData({ 
                                    fileIndex, 
                                    filePath: file.path, 
                                    fileName: file.name,
                                    parcelleIndex: index 
                                  })
                                  setShowDeleteConfirm(true)
                                }}
                                className="px-2 py-1 h-auto"
                              >
                                <Trash2 className="w-3 h-3 text-red-500" />
                              </Button>
                            </div>
                          </div>
                        ))}
                        {(parcelle.certificatFilesToUpload || []).map((file, fileIndex) => (
                          <div
                            key={`upload-${fileIndex}`}
                            className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200"
                          >
                            <span className="text-sm text-black truncate">{file.name}</span>
                            <div className="flex gap-1 flex-shrink-0">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  const url = URL.createObjectURL(file)
                                  setPreviewPdfUrl(url)
                                  setPreviewFileName(file.name)
                                }}
                                className="text-blue-500 border-blue-500 hover:bg-blue-50 text-xs px-2 py-1 h-auto"
                              >
                                Aperçu
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  const newParcelles = [...parcelles]
                                  newParcelles[index].certificatFilesToUpload = (newParcelles[index].certificatFilesToUpload || []).filter(
                                    (_, i) => i !== fileIndex,
                                  )
                                  setParcelles(newParcelles)
                                }}
                                className="px-2 py-1 h-auto"
                              >
                                <Trash2 className="w-3 h-3 text-red-500" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Section - Notes et documents */}
            <Card className="border border-black bg-white">
              <CardHeader>
                <CardTitle className="text-base font-medium text-black flex items-center gap-2">
                  <FileText className="w-5 h-5 text-violet-600" />
                  Notes et documents
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="space-y-2">
                    <Label htmlFor="notes" className="text-sm font-medium text-black">
                      Notes
                    </Label>
                    <Textarea
                      id="notes"
                      placeholder="Ajoutez des notes..."
                      rows={4}
                      value={foncierData.notes}
                      onChange={(e) => setFoncierData({ ...foncierData, notes: e.target.value })}
                      className="resize-none border-gray-300"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-sm font-medium text-black">
                      Note de renseignements / Cahier des charges
                    </Label>
                    <div className={`rounded-lg p-4 text-center transition-colors h-[112px] flex items-center justify-center ${
                      (cahierChargesFiles.length > 0 || cahierChargesFilesToUpload.length > 0)
                        ? "border border-dashed border-gray-200 hover:border-gray-300"
                        : "border-2 border-dashed border-gray-300 hover:border-gray-400"
                    }`}>
                      <input
                        type="file"
                        accept="application/pdf"
                        multiple
                        onChange={async (e) => {
                          if (e.target.files && currentFoncierId && projectId) {
                            const newFiles = Array.from(e.target.files)
                            setUploadingCahierCharges(true)
                            try {
                              const uploadedFiles: Array<{ path: string; name: string }> = []
                              for (const file of newFiles) {
                                const result = await uploadFoncierDocument(
                                  Number(projectId),
                                  currentFoncierId,
                                  file,
                                  "urbanisme_note",
                                  false
                                )
                                uploadedFiles.push({ path: result.document_path, name: result.original_filename })
                              }
                              // Mettre à jour l'état une seule fois avec tous les fichiers
                              if (uploadedFiles.length > 0) {
                                setCahierChargesFiles(prev => [...prev, ...uploadedFiles])
                              }
                            } catch (error) {
                              console.error("Erreur lors de l'upload:", error)
                              alert("Erreur lors de l'upload du fichier")
                            } finally {
                              setUploadingCahierCharges(false)
                            }
                          } else if (e.target.files) {
                            // Si pas encore de foncier, garder les fichiers pour upload après création
                            const newFiles = Array.from(e.target.files)
                            setCahierChargesFilesToUpload(prev => [...prev, ...newFiles])
                          }
                        }}
                        className="hidden"
                        id="cahierCharges"
                      />
                      <label
                        htmlFor="cahierCharges"
                        className={`cursor-pointer flex flex-col items-center gap-2 transition-colors ${
                          (cahierChargesFiles.length > 0 || cahierChargesFilesToUpload.length > 0)
                            ? "text-gray-500 hover:text-gray-700"
                            : "text-gray-600 hover:text-gray-800"
                        }`}
                      >
                        <Plus className={`${(cahierChargesFiles.length > 0 || cahierChargesFilesToUpload.length > 0) ? "w-5 h-5" : "w-6 h-6"}`} />
                        <span className="text-sm">
                          {(cahierChargesFiles.length > 0 || cahierChargesFilesToUpload.length > 0) ? "Ajouter un autre PDF" : "Ajouter PDF"}
                        </span>
                      </label>
                    </div>
                    {uploadingCahierCharges && <p className="text-sm text-blue-500">Upload en cours...</p>}
                  </div>
                </div>

                {(cahierChargesFiles.length > 0 || cahierChargesFilesToUpload.length > 0) && (
                  <div className="grid grid-cols-2 gap-4 mt-6">
                    {cahierChargesFiles.map((file, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200"
                      >
                        <span className="text-sm text-black truncate">{file.name}</span>
                        <div className="flex gap-1 flex-shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={async () => {
                              try {
                                const url = await getDocumentPreviewUrl(file.path)
                                setPreviewPdfUrl(url)
                                setPreviewFileName(file.name)
                              } catch (error) {
                                console.error("Erreur lors de l'ouverture du document:", error)
                                alert("Erreur lors de l'ouverture du document")
                              }
                            }}
                            className="text-blue-500 border-blue-500 hover:bg-blue-50 text-xs px-2 py-1 h-auto"
                          >
                            Aperçu
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setDeleteConfirmType("document")
                              setDeleteConfirmData({ index, filePath: file.path, fileName: file.name })
                              setShowDeleteConfirm(true)
                            }}
                            className="px-2 py-1 h-auto"
                          >
                            <Trash2 className="w-3 h-3 text-red-500" />
                          </Button>
                        </div>
                      </div>
                    ))}
                    {cahierChargesFilesToUpload.map((file, index) => (
                      <div
                        key={`upload-${index}`}
                        className="flex items-center justify-between p-3 bg-gray-50 rounded-lg border border-gray-200"
                      >
                        <span className="text-sm text-black truncate">{file.name}</span>
                        <div className="flex gap-1 flex-shrink-0">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              const url = URL.createObjectURL(file)
                              setPreviewPdfUrl(url)
                              setPreviewFileName(file.name)
                            }}
                            className="text-blue-500 border-blue-500 hover:bg-blue-50 text-xs px-2 py-1 h-auto"
                          >
                            Aperçu
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setCahierChargesFilesToUpload(cahierChargesFilesToUpload.filter((_, i) => i !== index))
                            }}
                            className="px-2 py-1 h-auto"
                          >
                            <Trash2 className="w-3 h-3 text-red-500" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="flex justify-end pt-6">
              <LoadingButton
                loading={loadingFoncier}
                loadingText="Enregistrement..."
                onClick={async () => {
                  if (!projectId) return
                  
                  setLoading(true, "Enregistrement en cours...")
                  setLoadingFoncier(true)
                  try {
                    // Préparer les données d'acquisition
                    const acquisition = {
                      price_mad: Number.parseFloat(foncierData.prixAcquisition.replace(/\s/g, "").replace(/,/g, ".")) || 0,
                      compromis_date: foncierData.dateCompromis ? foncierData.dateCompromis.toISOString().split('T')[0] : undefined,
                      echeanciers: echeanciers.map(ech => ({
                        duration_months: Number.parseInt(ech.duree) || 0,
                        calculated_date: ech.dateCalculee ? ech.dateCalculee.toISOString().split('T')[0] : undefined,
                        percentage: Number.parseFloat(ech.pourcentage.replace(/\s/g, "").replace(/,/g, ".")) || 0,
                        amount_mad: Number.parseFloat(ech.montant.replace(/\s/g, "").replace(/,/g, ".")) || 0,
                      })),
                    }
                    
                    // Préparer les parcelles
                    const parcels = parcelles.map((parc, index) => ({
                      parcel_number: index + 1,
                      parcel_reference: parc.nom || null,
                      legal_type: parc.typeSituation || null,
                    }))
                    
                    if (currentFoncierId) {
                      // Mise à jour
                      await updateFoncier(
                        Number(projectId),
                        currentFoncierId,
                        {
                          google_maps_link: foncierData.googleMapsUrl,
                          surface_m2: Number.parseFloat(foncierData.surfaceTotale.replace(/\s/g, "").replace(/,/g, ".")) || 0,
                          acquisition,
                          parcels,
                          notes: foncierData.notes,
                        }
                      )
                      
                      // Uploader les fichiers en attente
                      for (const file of planCadastralFilesToUpload) {
                        const result = await uploadFoncierDocument(Number(projectId), currentFoncierId, file, "cadastral_plan", false)
                        setPlanCadastralFiles(prev => [...prev, { path: result.document_path, name: result.original_filename }])
                      }
                      setPlanCadastralFilesToUpload([])
                      
                      for (const file of cahierChargesFilesToUpload) {
                        const result = await uploadFoncierDocument(Number(projectId), currentFoncierId, file, "urbanisme_note", false)
                        setCahierChargesFiles(prev => [...prev, { path: result.document_path, name: result.original_filename }])
                      }
                      setCahierChargesFilesToUpload([])
                      
                      // Uploader les certificats de parcelle en attente
                      for (let i = 0; i < parcelles.length; i++) {
                        const parcelle = parcelles[i]
                        if (parcelle.id && typeof parcelle.id === 'number' && (parcelle.certificatFilesToUpload?.length || 0) > 0) {
                          const uploadedFiles: Array<{ path: string; name: string }> = []
                          for (const file of (parcelle.certificatFilesToUpload || [])) {
                            const uploadResult = await uploadParcelleCertificate(Number(projectId), currentFoncierId, parcelle.id, file, false)
                            uploadedFiles.push({ path: uploadResult.document_path, name: uploadResult.original_filename })
                          }
                          const newParcelles = [...parcelles]
                          newParcelles[i].certificatFiles = [...(newParcelles[i].certificatFiles || []), ...uploadedFiles]
                          newParcelles[i].certificatFilesToUpload = []
                          setParcelles(newParcelles)
                        }
                      }
                    } else {
                      // Création
                      const result = await createFoncier(Number(projectId),                         {
                          google_maps_link: foncierData.googleMapsUrl,
                          surface_m2: Number.parseFloat(foncierData.surfaceTotale.replace(/\s/g, "").replace(/,/g, ".")) || 0,
                        acquisition,
                        parcels,
                        notes: foncierData.notes,
                      })
                      
                      setCurrentFoncierId(result.id)
                      
                      // Uploader les fichiers en attente
                      for (const file of planCadastralFilesToUpload) {
                        const uploadResult = await uploadFoncierDocument(Number(projectId), result.id, file, "cadastral_plan", false)
                        setPlanCadastralFiles(prev => [...prev, { path: uploadResult.document_path, name: uploadResult.original_filename }])
                      }
                      setPlanCadastralFilesToUpload([])
                      
                      for (const file of cahierChargesFilesToUpload) {
                        const uploadResult = await uploadFoncierDocument(Number(projectId), result.id, file, "urbanisme_note", false)
                        setCahierChargesFiles(prev => [...prev, { path: uploadResult.document_path, name: uploadResult.original_filename }])
                      }
                      setCahierChargesFilesToUpload([])
                      
                      // Recharger les données pour avoir les IDs des parcelles
                      const fonciers = await fetchFonciers(Number(projectId))
                      if (fonciers && fonciers.length > 0) {
                        const foncier = fonciers[0]
                        if (foncier.parcels && foncier.parcels.length > 0) {
                          const updatedParcelles = foncier.parcels.map((parc: any, idx: number) => ({
                            id: parc.id || parcelles[idx]?.id || "",
                            typeSituation: parc.legal_type || parcelles[idx]?.typeSituation || "",
                            nom: parc.parcel_reference || parcelles[idx]?.nom || "",
                            certificatFiles: [],
                            certificatFilesToUpload: parcelles[idx]?.certificatFilesToUpload || [],
                          }))
                          setParcelles(updatedParcelles)
                          
                          // Uploader les certificats de parcelle en attente
                          for (let i = 0; i < updatedParcelles.length; i++) {
                            const parcelle = updatedParcelles[i]
                            if (parcelle.id && typeof parcelle.id === 'number' && (parcelle.certificatFilesToUpload?.length || 0) > 0) {
                              const uploadedFiles: Array<{ path: string; name: string }> = []
                              for (const file of (parcelle.certificatFilesToUpload || [])) {
                                const uploadResult = await uploadParcelleCertificate(Number(projectId), result.id, parcelle.id, file, false)
                                uploadedFiles.push({ path: uploadResult.document_path, name: uploadResult.original_filename })
                              }
                              // Mettre à jour les parcelles avec les fichiers uploadés
                              const newParcelles = [...updatedParcelles]
                              newParcelles[i].certificatFiles = uploadedFiles
                              newParcelles[i].certificatFilesToUpload = []
                              setParcelles(newParcelles)
                            }
                          }
                        }
                      }
                    }
                    
                    // Recharger les données pour synchroniser avec le backend
                    const updatedFonciers = await fetchFonciers(Number(projectId))
                    if (updatedFonciers && updatedFonciers.length > 0) {
                      const updatedFoncier = updatedFonciers[0]
                      
                      // Mettre à jour les fichiers plan cadastral
                      if (updatedFoncier.cadastral_plan_path) {
                        let paths: string[] = []
                        if (typeof updatedFoncier.cadastral_plan_path === 'string') {
                          try {
                            const parsed = JSON.parse(updatedFoncier.cadastral_plan_path)
                            paths = Array.isArray(parsed) ? parsed : [parsed]
                          } catch {
                            paths = [updatedFoncier.cadastral_plan_path]
                          }
                        } else if (Array.isArray(updatedFoncier.cadastral_plan_path)) {
                          paths = updatedFoncier.cadastral_plan_path
                        }
                        setPlanCadastralFiles(paths.map(path => ({ path, name: path.split('/').pop() || 'document.pdf' })))
                      }
                      
                      // Mettre à jour les fichiers cahier des charges
                      if (updatedFoncier.urbanisme_note_path) {
                        let paths: string[] = []
                        if (typeof updatedFoncier.urbanisme_note_path === 'string') {
                          try {
                            const parsed = JSON.parse(updatedFoncier.urbanisme_note_path)
                            paths = Array.isArray(parsed) ? parsed : [parsed]
                          } catch {
                            paths = [updatedFoncier.urbanisme_note_path]
                          }
                        } else if (Array.isArray(updatedFoncier.urbanisme_note_path)) {
                          paths = updatedFoncier.urbanisme_note_path
                        }
                        setCahierChargesFiles(paths.map(path => ({ path, name: path.split('/').pop() || 'document.pdf' })))
                      }
                      
                      // Mettre à jour les certificats de parcelle
                      if (updatedFoncier.parcels) {
                        const updatedParcelles = updatedFoncier.parcels.map((parc: any) => {
                          let certificatPaths: string[] = []
                          if (parc.property_certificate_path) {
                            if (typeof parc.property_certificate_path === 'string') {
                              try {
                                const parsed = JSON.parse(parc.property_certificate_path)
                                certificatPaths = Array.isArray(parsed) ? parsed : [parsed]
                              } catch {
                                certificatPaths = [parc.property_certificate_path]
                              }
                            } else if (Array.isArray(parc.property_certificate_path)) {
                              certificatPaths = parc.property_certificate_path
                            }
                          }
                          
                          return {
                            id: parc.id || "",
                            typeSituation: parc.legal_type || "",
                            nom: parc.parcel_reference || "",
                            certificatFiles: certificatPaths.map((path: string) => ({ 
                              path, 
                              name: path.split('/').pop() || 'certificate.pdf' 
                            })),
                            certificatFilesToUpload: [],
                          }
                        })
                        setParcelles(updatedParcelles)
                      }
                    }
                    
                    setShowSuccessNotification(true)
                    setTimeout(() => setShowSuccessNotification(false), 3000)
                  } catch (error) {
                    console.error("Erreur lors de l'enregistrement:", error)
                    alert("Erreur lors de l'enregistrement du foncier")
                  } finally {
                    setLoadingFoncier(false)
                    setLoading(false)
                  }
                }}
                className="bg-teal-600 hover:bg-teal-700 text-white px-8"
              >
                <Save className="w-4 h-4 mr-2" />
                Enregistrer
              </LoadingButton>
            </div>

            {/* PDF Preview Modal - Inspiré de la page d'accueil */}
            {previewPdfUrl && (
              <div className="fixed inset-0 bg-black/80 flex items-start justify-center z-[100] p-6 pt-8">
                <div className="bg-white rounded-2xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-auto border border-black">
                  <div className="p-4 border-b border-gray-200 flex items-center justify-between sticky top-0 bg-white z-10">
                    <h2 className="text-lg font-semibold text-black">{previewFileName}</h2>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          if (previewPdfUrl) {
                            window.open(previewPdfUrl, "_blank", "noopener,noreferrer")
                          }
                        }}
                        className="text-blue-500 border-blue-500 hover:bg-blue-50"
                      >
                        <ExternalLink className="w-4 h-4 mr-2" />
                        Ouvrir dans autre page
                      </Button>
                      <button
                        onClick={() => setPreviewPdfUrl(null)}
                        className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                      </button>
                    </div>
                  </div>
                  <div className="p-6">
                    <iframe src={previewPdfUrl} className="w-full h-[70vh] border border-gray-200 rounded-lg" />
                  </div>
                </div>
              </div>
            )}

            {/* Google Maps Preview Modal */}
            <Dialog open={showGoogleMapsModal} onOpenChange={() => {}}>
              <DialogContent className="max-w-6xl h-[85vh] flex flex-col p-0" showCloseButton={false}>
                <DialogHeader className="px-6 pt-6 pb-4 border-b border-gray-200 flex-shrink-0">
                  <DialogTitle className="sr-only">Localisation sur Google Maps</DialogTitle>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <MapPin className="w-8 h-8 text-teal-600" />
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const url = foncierData.googleMapsUrl.startsWith("http")
                            ? foncierData.googleMapsUrl
                            : `https://${foncierData.googleMapsUrl}`
                          window.open(url, "_blank", "noopener,noreferrer")
                        }}
                        className="text-teal-600 border-teal-600 hover:bg-teal-50"
                      >
                        <ExternalLink className="w-4 h-4 mr-2" />
                        Ouvrir dans Google Maps
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setShowGoogleMapsModal(false)}
                      >
                        Fermer
                      </Button>
                    </div>
                  </div>
                </DialogHeader>
                <div className="flex-1 overflow-hidden px-6 pb-6 pt-4 min-h-0">
                  {foncierData.googleMapsUrl && (() => {
                    // Convertir l'URL Google Maps en format embed
                    let embedUrl = foncierData.googleMapsUrl.trim()
                    
                    // Normaliser l'URL
                    if (!embedUrl.startsWith("http")) {
                      embedUrl = `https://${embedUrl}`
                    }
                    
                    // Convertir l'URL Google Maps en format embed
                    try {
                      const url = new URL(embedUrl)
                      
                      // Si c'est déjà une URL embed, l'utiliser directement
                      if (url.pathname.includes("/embed")) {
                        // Déjà en format embed
                      } else if (url.pathname.includes("/@")) {
                        // URL avec coordonnées (@lat,lng,zoom) - format le plus commun
                        const match = url.pathname.match(/@([0-9.-]+),([0-9.-]+)(?:,([0-9.]+)z)?/)
                        if (match) {
                          const [, lat, lng] = match
                          // Utiliser le format simple avec coordonnées
                          embedUrl = `https://www.google.com/maps?q=${lat},${lng}&output=embed`
                        } else {
                          // Essayer d'extraire les coordonnées d'une autre manière
                          const coordsMatch = url.pathname.match(/@(-?\d+\.?\d*),(-?\d+\.?\d*)/)
                          if (coordsMatch) {
                            const [, lat, lng] = coordsMatch
                            embedUrl = `https://www.google.com/maps?q=${lat},${lng}&output=embed`
                          }
                        }
                      } else if (url.searchParams.has("q")) {
                        // URL avec paramètre q (query)
                        const query = url.searchParams.get("q")
                        embedUrl = `https://www.google.com/maps?q=${encodeURIComponent(query || "")}&output=embed`
                      } else if (url.searchParams.has("ll")) {
                        // URL avec paramètre ll (lat,lng)
                        const ll = url.searchParams.get("ll")
                        embedUrl = `https://www.google.com/maps?q=${ll}&output=embed`
                      } else {
                        // Pour les autres formats, essayer d'utiliser l'URL avec output=embed
                        url.searchParams.set("output", "embed")
                        embedUrl = url.toString()
                      }
                    } catch (error) {
                      // Si l'URL n'est pas valide, essayer une conversion simple
                      console.warn("Erreur lors de la conversion de l'URL Google Maps:", error)
                      // Essayer d'ajouter output=embed à la fin
                      if (embedUrl.includes("?")) {
                        embedUrl = `${embedUrl}&output=embed`
                      } else {
                        embedUrl = `${embedUrl}?output=embed`
                      }
                    }
                    
                    return (
                      <iframe
                        src={embedUrl}
                        className="w-full h-full rounded-lg border border-gray-200"
                        allowFullScreen
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                        title="Google Maps - Localisation du projet"
                      />
                    )
                  })()}
                </div>
              </DialogContent>
            </Dialog>
          </div>
        )

      case "programme-volumetrie":
        return (
          <div className="space-y-6">
            {/* Message temporaire - Contenu masqué */}
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center">
              <h1 className="text-3xl font-semibold text-black mb-4">Programme & Volumétrie</h1>
              <p className="text-xl text-gray-600">En cours...</p>
            </div>

            {/* 
            ============================================
            CONTENU MASQUÉ TEMPORAIREMENT
            ============================================
            */}
            {false && (
              <>
            {/* Success Notification */}
            {showSuccessNotification && (
              <div className="fixed top-6 right-6 bg-green-500 text-white px-6 py-3 rounded-lg shadow-lg z-50 animate-in fade-in slide-in-from-top-5">
                Programme et volumétrie enregistré avec succès
              </div>
            )}

            {/* Header */}
            <div className="flex justify-between items-center">
              <h1 className="text-2xl font-semibold text-black">Programme & Volumétrie</h1>
              <Button className="bg-teal-600 hover:bg-teal-700 text-white shadow-sm hidden">
                <FileSpreadsheetIcon className="w-4 h-4 mr-2" />
                Exporter en Excel
              </Button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Section Upload Documents */}
              <Card className="border border-black">
                <CardHeader>
                  <CardTitle className="text-base font-medium text-black flex items-center gap-2">
                    <FileText className="w-5 h-5 text-violet-600" />
                    Documents
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div>
                    <Input
                      type="file"
                      accept=".pdf"
                      multiple
                      className="border-black"
                      onChange={(e) => {
                        if (e.target.files) {
                          const fileArray = Array.from(e.target.files).map((f, i) => ({
                            id: `${Date.now()}-${i}`,
                            name: f.name,
                          }))
                          console.log("[v0] Files added:", fileArray)
                        }
                      }}
                    />
                  </div>
                  {[].length > 0 && (
                    <div className="grid grid-cols-2 gap-3">
                      {[].map((file: any, idx: number) => (
                        <div key={idx} className="flex items-center justify-between p-3 border border-black rounded-lg">
                          <div className="flex items-center gap-2">
                            <FileText className="w-4 h-4 text-black" />
                            <span className="text-sm text-black">{file.name}</span>
                          </div>
                          <Button size="sm" variant="ghost" className="text-blue-600 hover:text-blue-700">
                            <Eye className="w-4 h-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Section Type de concept */}
              <Card className="border border-black">
                <CardHeader>
                  <CardTitle className="text-base font-medium text-black">Type de concept</CardTitle>
                </CardHeader>
                <CardContent>
                  <select className="w-full border border-gray-300 rounded-md px-3 py-2 text-black">
                    <option value="">Sélectionner un type</option>
                    <option value="lotissement">Lotissement</option>
                    <option value="construction">Construction</option>
                    <option value="mixed-use">Mixed Use</option>
                  </select>
                </CardContent>
              </Card>
            </div>
            {[].length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {[].map((file: any, idx: number) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between p-3 border border-gray-200 rounded-lg bg-gray-50"
                  >
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-gray-600" />
                      <span className="text-sm text-black">{file.name}</span>
                    </div>
                    <Button size="sm" variant="ghost" className="text-blue-600 hover:text-blue-700">
                      <Eye className="w-4 h-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            <Card className="border border-black">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base font-medium text-black flex items-center gap-2">
                    <Layers className="w-5 h-5 text-amber-600" />
                    Tranches du programme
                  </CardTitle>
                  <div className="flex items-center gap-3">
                    <Label className="text-sm font-medium text-black whitespace-nowrap">Nombre de tranches</Label>
                    <Input
                      type="number"
                      min="1"
                      max="8"
                      value={tranches.length}
                      onChange={(e) => {
                        const nb = Math.min(8, Math.max(1, Number.parseInt(e.target.value) || 1))
                        if (nb < tranches.length) {
                          setTranches(tranches.slice(0, nb))
                        } else {
                          const newTranches = [...tranches]
                          for (let i = tranches.length; i < nb; i++) {
                            newTranches.push({ id: `${i + 1}`, type: null })
                          }
                          setTranches(newTranches)
                        }
                      }}
                      className="w-20 border-gray-300"
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-6">
                {tranches.map((tranche, index) => (
                  <div
                    key={tranche.id}
                    className={`p-4 rounded-lg border-2 ${
                      tranche.type === "lots"
                        ? "border-blue-500"
                        : tranche.type === "construction"
                          ? "border-violet-500"
                          : "border-black"
                    } ${index > 0 ? "mt-4" : ""}`}
                  >
                    <h4 className="text-sm font-medium text-black mb-4 flex items-center gap-2">
                      <span className="w-6 h-6 bg-black/10 rounded-full flex items-center justify-center text-xs font-bold">
                        {index + 1}
                      </span>
                      Tranche {index + 1}
                    </h4>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <button
                        onClick={() => {
                          const newTranches = [...tranches]
                          newTranches[index].type = "lots"
                          setTranches(newTranches)
                        }}
                        className={`flex flex-col items-center justify-center p-6 border-2 rounded-lg transition-colors ${
                          tranche.type === "lots"
                            ? "border-blue-500 bg-blue-50/30"
                            : "border-blue-500 hover:bg-blue-50/20"
                        }`}
                      >
                        <Layers className="w-8 h-8 text-blue-600 mb-2" />
                        <span className="font-medium text-black">Lots</span>
                        <span className="text-xs text-black/60 text-center mt-1">
                          Lotissement et répartition par lots
                        </span>
                      </button>

                      <button
                        onClick={() => {
                          const newTranches = [...tranches]
                          newTranches[index].type = "construction"
                          setTranches(newTranches)
                        }}
                        className={`flex flex-col items-center justify-center p-6 border-2 rounded-lg transition-colors ${
                          tranche.type === "construction"
                            ? "border-violet-500 bg-violet-50/30"
                            : "border-violet-500 hover:bg-violet-50/20"
                        }`}
                      >
                        <Building2 className="w-8 h-8 text-violet-600 mb-2" />
                        <span className="font-medium text-black">Construction</span>
                        <span className="text-xs text-black/60 text-center mt-1">Programme de construction</span>
                      </button>
                    </div>

                    {tranche.type === "lots" && (
                      <div className="space-y-4 pt-4 border-t border-black">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-semibold text-black">Paramètres des Lots</h3>
                          <div className="flex items-center gap-2">
                            <Label className="text-xs font-medium">Nombre de lots</Label>
                            <Input
                              type="number"
                              min="1"
                              max="8"
                              value={lotsCount || 1}
                              onChange={(e) => {
                                const nb = Math.max(1, Math.min(8, Number.parseInt(e.target.value) || 1))
                                setLotsCount(nb)
                                const newLots = [...(lotsList[tranche.id] || [])]
                                while (newLots.length < nb) {
                                  newLots.push({ etages: 0, rdc: "commercial" })
                                }
                                setLotsList({
                                  ...lotsList,
                                  [tranche.id]: newLots.slice(0, nb),
                                })
                              }}
                              className="w-16 h-9 border-gray-300 text-sm focus:border-black"
                            />
                          </div>
                        </div>

                        <div className="space-y-3 pl-2">
                          {Array.from({ length: lotsCount || 1 }).map((_, idx) => (
                            <div key={idx} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              <div>
                                <Label className="text-xs font-medium text-black/70">
                                  Nombre d'étages hors RDC (Lot {idx + 1})
                                </Label>
                                <Input
                                  type="number"
                                  min="0"
                                  value={lotsList[tranche.id]?.[idx]?.etages || 0}
                                  onChange={(e) => {
                                    const newLots = [...(lotsList[tranche.id] || [])]
                                    if (newLots[idx]) {
                                      newLots[idx].etages = Number.parseInt(e.target.value) || 0
                                      setLotsList({
                                        ...lotsList,
                                        [tranche.id]: newLots,
                                      })
                                    }
                                  }}
                                  className="border-gray-300 h-9 text-sm mt-1"
                                />
                              </div>
                              <div>
                                <Label className="text-xs font-medium text-black/70">RDC (Lot {idx + 1})</Label>
                                <select
                                  value={lotsList[tranche.id]?.[idx]?.rdc || "commercial"}
                                  onChange={(e) => {
                                    const newLots = [...(lotsList[tranche.id] || [])]
                                    if (newLots[idx]) {
                                      newLots[idx].rdc = e.target.value
                                      setLotsList({
                                        ...lotsList,
                                        [tranche.id]: newLots,
                                      })
                                    }
                                  }}
                                  className="w-full border border-gray-300 rounded-md px-3 py-2 h-9 text-sm mt-1"
                                >
                                  <option value="commercial">Commercial</option>
                                  <option value="habitation">Habitation</option>
                                </select>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="space-y-3">
                          <Label className="text-sm font-medium text-black">Pourcentages</Label>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                              <Label className="text-xs text-black/70">% de la tranche par rapport au terrain</Label>
                              <Input type="number" step="0.01" className="border-gray-300 h-9 text-sm mt-1" />
                            </div>
                            <div>
                              <Label className="text-xs text-black/70">% Voirie</Label>
                              <Input type="number" step="0.01" className="border-gray-300 h-9 text-sm mt-1" />
                            </div>
                            <div>
                              <Label className="text-xs text-black/70">% Espace Vert</Label>
                              <Input type="number" step="0.01" className="border-gray-300 h-9 text-sm mt-1" />
                            </div>
                            <div>
                              <Label className="text-xs text-black/70">% Équipement Privé</Label>
                              <Input type="number" step="0.01" className="border-gray-300 h-9 text-sm mt-1" />
                            </div>
                            <div>
                              <Label className="text-xs text-black/70">% Équipement Public</Label>
                              <Input type="number" step="0.01" className="border-gray-300 h-9 text-sm mt-1" />
                            </div>
                          </div>
                        </div>

                        <div className="border border-black rounded-lg p-4 space-y-2">
                          <h3 className="text-sm font-semibold text-black">Résultats calculés</h3>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                            <div className="flex justify-between">
                              <span className="text-black/70">Surface de la tranche:</span>
                              <span className="font-medium text-black">0.00 m²</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-black/70">Surface Voirie:</span>
                              <span className="font-medium text-black">0.00 m²</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-black/70">Surface Espace Vert:</span>
                              <span className="font-medium text-black">0.00 m²</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-black/70">Surface Équipement Privé:</span>
                              <span className="font-medium text-black">0.00 m²</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-black/70">Surface Équipement Public:</span>
                              <span className="font-medium text-black">0.00 m²</span>
                            </div>
                            <div className="flex justify-between md:col-span-2 pt-2 border-t border-black">
                              <span className="font-semibold text-black">Surface Vendable:</span>
                              <span className="font-bold text-black">0.00 m²</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {tranche.type === "construction" && (
                      <div className="space-y-4 pt-4 border-t border-black">
                        {/* Surface de la tranche */}
                        <div>
                          <Label className="text-sm font-medium text-black">Surface de la tranche (m²)</Label>
                          <Input
                            type="number"
                            step="0.01"
                            placeholder="Ex: 50 000.00"
                            className="w-full md:w-64 border-gray-300 mt-1"
                          />
                        </div>

                        {/* Typologies - Checkboxes */}
                        <div className="space-y-3 border-t border-black pt-4">
                          <Label className="text-sm font-medium text-black">Typologies</Label>
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                id={`appartement-${index}`}
                                className="w-4 h-4"
                                checked={trancheTypologies[`tranche-${index}`]?.appartement || false}
                                onChange={() => toggleTypology(index, "appartement")}
                              />
                              <Label htmlFor={`appartement-${index}`} className="text-black text-sm font-normal">
                                Appartement
                              </Label>
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                id={`bureau-${index}`}
                                className="w-4 h-4"
                                checked={trancheTypologies[`tranche-${index}`]?.bureau || false}
                                onChange={() => toggleTypology(index, "bureau")}
                              />
                              <Label htmlFor={`bureau-${index}`} className="text-black text-sm font-normal">
                                Bureau
                              </Label>
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                id={`commerce-${index}`}
                                className="w-4 h-4"
                                checked={trancheTypologies[`tranche-${index}`]?.commerce || false}
                                onChange={() => toggleTypology(index, "commerce")}
                              />
                              <Label htmlFor={`commerce-${index}`} className="text-black text-sm font-normal">
                                Commerce
                              </Label>
                            </div>
                            <div className="flex items-center gap-2 ml-6">
                              <input
                                type="checkbox"
                                id={`mezzanine-${index}`}
                                className="w-4 h-4"
                                checked={
                                  trancheTypologies[`tranche-${index}`]?.commerce &&
                                  trancheTypologies[`tranche-${index}`]?.mezzanine
                                    ? true
                                    : false
                                }
                                onChange={() => toggleTypology(index, "mezzanine")}
                                disabled={!trancheTypologies[`tranche-${index}`]?.commerce}
                              />
                              <Label
                                htmlFor={`mezzanine-${index}`}
                                className={
                                  trancheTypologies[`tranche-${index}`]?.commerce
                                    ? "text-black text-sm font-normal"
                                    : "text-black/50 text-sm font-normal"
                                }
                              >
                                Mezzanine (si Commerce)
                              </Label>
                            </div>
                          </div>
                        </div>

                        {/* SHOB / SHON Radio Buttons */}
                        <div className="space-y-3 border-t border-black pt-4">
                          <Label className="text-sm font-medium text-black">Calcul SHOB ou SHON</Label>
                          <div className="space-y-2">
                            <div className="flex items-center gap-2">
                              <input
                                type="radio"
                                id={`shob-radio-${index}`}
                                name={`shob-shon-${index}`}
                                className="w-4 h-4"
                                checked={trancheSHOBSHON[`tranche-${index}`] === "SHOB"}
                                onChange={() =>
                                  setTrancheSHOBSHON((prev) => ({ ...prev, [`tranche-${index}`]: "SHOB" }))
                                }
                              />
                              <Label htmlFor={`shob-radio-${index}`} className="text-black text-sm font-normal">
                                SHOB
                              </Label>
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="radio"
                                id={`shon-radio-${index}`}
                                name={`shob-shon-${index}`}
                                className="w-4 h-4"
                                checked={trancheSHOBSHON[`tranche-${index}`] === "SHON"}
                                onChange={() =>
                                  setTrancheSHOBSHON((prev) => ({ ...prev, [`tranche-${index}`]: "SHON" }))
                                }
                              />
                              <Label htmlFor={`shon-radio-${index}`} className="text-black text-sm font-normal">
                                SHON
                              </Label>
                            </div>
                          </div>
                        </div>

                        {trancheTypologies[`tranche-${index}`] &&
                          Object.values(trancheTypologies[`tranche-${index}`])
                            .slice(0, 3)
                            .some((v) => v) &&
                          trancheSHOBSHON[`tranche-${index}`] && (
                            <>
                              {/* Appartement fields - SHON */}
                              {trancheTypologies[`tranche-${index}`]?.appartement &&
                                trancheSHOBSHON[`tranche-${index}`] === "SHON" && (
                                  <div className="space-y-3 border-t border-black pt-4">
                                    <Label className="text-sm font-medium text-black">Appartement - SHON</Label>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                      <div>
                                        <Label className="text-xs text-black/70">SHON Appartement (m²)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 50 000.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">SHON/SHOB (%)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 80.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">Ratio terrasse (%)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 10.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">SHON parking (m²)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 2 000.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">Surface parking (m²)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 3 000.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                    </div>
                                    {/* Résultats Appartement */}
                                    <div className="space-y-3 border-t border-black pt-4">
                                      <Label className="text-sm font-medium text-black">Résultats - Appartement</Label>
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        <div
                                          className={`flex flex-col p-4 border rounded-lg bg-white hover:shadow-sm transition-shadow border-red-400`}
                                        >
                                          <span className="text-xs text-black/60 font-medium mb-1">SHON Vendable</span>
                                          <span className="text-2xl font-bold text-black">0.00</span>
                                          <span className="text-xs text-black/60 mt-1">m²</span>
                                        </div>
                                        <div
                                          className={`flex flex-col p-4 border rounded-lg bg-white hover:shadow-sm transition-shadow border-red-400`}
                                        >
                                          <span className="text-xs text-black/60 font-medium mb-1">
                                            Surface Terrasse
                                          </span>
                                          <span className="text-2xl font-bold text-black">0.00</span>
                                          <span className="text-xs text-black/60 mt-1">m²</span>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                )}

                              {/* Appartement fields - SHOB */}
                              {trancheTypologies[`tranche-${index}`]?.appartement &&
                                trancheSHOBSHON[`tranche-${index}`] === "SHOB" && (
                                  <div className="space-y-3 border-t border-black pt-4">
                                    <Label className="text-sm font-medium text-black">Appartement - SHOB</Label>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                      <div>
                                        <Label className="text-xs text-black/70">SHOB Appartement (m²)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 50 000.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">Taux de perte Appartement (%)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 15.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">SHOB Terrasse Appartement (m²)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 5 000.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">SHOB Sous-sol Appartement (m²)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 2 000.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                )}

                              {/* Bureau fields - SHON */}
                              {trancheTypologies[`tranche-${index}`]?.bureau &&
                                trancheSHOBSHON[`tranche-${index}`] === "SHON" && (
                                  <div className="space-y-3 border-t border-black pt-4">
                                    <Label className="text-sm font-medium text-black">Bureau - SHON</Label>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                      <div>
                                        <Label className="text-xs text-black/70">SHON Bureau (m²)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 30 000.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">SHON/SHOB (%)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 85.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">Ratio terrasse (%)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 5.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">SHON parking (m²)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 1 500.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">Surface parking (m²)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 2 000.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                    </div>
                                    {/* Résultats Bureau */}
                                    <div className="space-y-3 border-t border-black pt-4">
                                      <Label className="text-sm font-medium text-black">Résultats - Bureau</Label>
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        <div
                                          className={`flex flex-col p-4 border rounded-lg bg-white hover:shadow-sm transition-shadow border-red-400`}
                                        >
                                          <span className="text-xs text-black/60 font-medium mb-1">SHON Vendable</span>
                                          <span className="text-2xl font-bold text-black">0.00</span>
                                          <span className="text-xs text-black/60 mt-1">m²</span>
                                        </div>
                                        <div
                                          className={`flex flex-col p-4 border rounded-lg bg-white hover:shadow-sm transition-shadow border-red-400`}
                                        >
                                          <span className="text-xs text-black/60 font-medium mb-1">
                                            Surface Terrasse
                                          </span>
                                          <span className="text-2xl font-bold text-black">0.00</span>
                                          <span className="text-xs text-black/60 mt-1">m²</span>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                )}

                              {/* Bureau fields - SHOB */}
                              {trancheTypologies[`tranche-${index}`]?.bureau &&
                                trancheSHOBSHON[`tranche-${index}`] === "SHOB" && (
                                  <div className="space-y-3 border-t border-black pt-4">
                                    <Label className="text-sm font-medium text-black">Bureau - SHOB</Label>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                      <div>
                                        <Label className="text-xs text-black/70">SHOB Bureau (m²)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 30 000.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">Taux de perte Bureau (%)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 20.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">SHOB Terrasse Bureau (m²)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 3 000.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">SHOB Sous-sol Bureau (m²)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 1 500.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                )}

                              {/* Commerce fields - SHON */}
                              {trancheTypologies[`tranche-${index}`]?.commerce &&
                                trancheSHOBSHON[`tranche-${index}`] === "SHON" && (
                                  <div className="space-y-3 border-t border-black pt-4">
                                    <Label className="text-sm font-medium text-black">Commerce - SHON</Label>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                      <div>
                                        <Label className="text-xs text-black/70">SHON Commerce (m²)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 20 000.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">SHON/SHOB Commerce (%)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 90.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                    </div>
                                    {/* Résultats Commerce */}
                                    <div className="space-y-3 border-t border-black pt-4">
                                      <Label className="text-sm font-medium text-black">Résultats - Commerce</Label>
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        <div
                                          className={`flex flex-col p-4 border rounded-lg bg-white hover:shadow-sm transition-shadow border-red-400`}
                                        >
                                          <span className="text-xs text-black/60 font-medium mb-1">SHON Vendable</span>
                                          <span className="text-2xl font-bold text-black">0.00</span>
                                          <span className="text-xs text-black/60 mt-1">m²</span>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                )}

                              {/* Commerce fields - SHOB */}
                              {trancheTypologies[`tranche-${index}`]?.commerce &&
                                trancheSHOBSHON[`tranche-${index}`] === "SHOB" && (
                                  <div className="space-y-3 border-t border-black pt-4">
                                    <Label className="text-sm font-medium text-black">Commerce - SHOB</Label>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                      <div>
                                        <Label className="text-xs text-black/70">SHOB Commerce (m²)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 20 000.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">Taux de perte Commerce (%)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 10.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                      <div>
                                        <Label className="text-xs text-black/70">SHOB Sous-sol Commerce (m²)</Label>
                                        <Input
                                          type="number"
                                          step="0.01"
                                          placeholder="Ex: 1 000.00"
                                          className="border-gray-300 h-9 text-sm mt-1"
                                        />
                                      </div>
                                    </div>
                                  </div>
                                )}
                            </>
                          )}
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>

            <div className="flex justify-end">
              <Button
                onClick={() => {
                  setShowSuccessNotification(true)
                  setTimeout(() => setShowSuccessNotification(false), 3000)
                }}
                className="bg-blue-600 hover:bg-blue-700 text-white px-8"
              >
                Enregistrer
              </Button>
            </div>
            </>
            )}
          </div>
        )

      case "programme-commercial":
        return (
          <div className="p-6 space-y-4">
            <h2 className="text-2xl font-semibold text-black">Programme commercial</h2>
            <Card className="border border-black bg-white">
              <CardContent className="pt-6">
                <div className="space-y-4">
                  <div>
                    <p className="text-sm font-medium text-black mb-2">Surface commerciale</p>
                    <p className="text-4xl font-bold text-black">2,500 m²</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )

      default:
        return (
          <div className="flex items-center justify-center h-64">
            <div className="text-center space-y-3">
              <FileText className="w-12 h-12 text-gray-400 mx-auto" />
              <p className="text-lg font-medium text-black">{menuItems.find((m) => m.id === activePage)?.label}</p>
              <p className="text-sm text-gray-500">Cette section sera disponible prochainement.</p>
            </div>
          </div>
        )
    }
  }

  // Placeholder for the actual save handler
  const handleSave = () => {
    console.log("Saving data...", { foncierData, echeanciers, parcelles, cahierChargesFiles })
    setShowSuccessNotification(true)
    setTimeout(() => setShowSuccessNotification(false), 3000)
  }

  return (
    <div className="flex h-screen bg-white">
      <aside
        className={`${
          isSidebarCollapsed ? "w-20" : "w-80"
        } bg-gradient-to-b from-gray-50 to-white border-r border-black transition-all duration-300 flex flex-col sticky top-0 h-screen overflow-y-auto scrollbar-hide`}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200">
          {!isSidebarCollapsed && (
            <img src="/images/lazrak-20group-20logo-20-281-29.png" alt="A.Lazrak" className="h-8 object-contain" />
          )}
          <button
            onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
            className={`p-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 transition-all duration-200 ${
              isSidebarCollapsed ? "mx-auto" : ""
            }`}
            title={isSidebarCollapsed ? "Ouvrir la sidebar" : "Réduire la sidebar"}
          >
            {isSidebarCollapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto scrollbar-hide p-4 space-y-2">
          {menuItems.map((item) => renderMenuItem(item))}
        </nav>
      </aside>

      {/* Main content */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="bg-white px-8 py-4 flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Button variant="ghost" size="sm" onClick={() => router.push("/")} className="text-black hover:bg-gray-100">
              <ArrowLeft className="w-5 h-5" />
            </Button>

            <div className="flex items-center gap-3">
              {activeIcon ? (
                <activeIcon.IconComponent className={`w-8 h-8 ${activeIcon.iconColor}`} />
              ) : (
                <img src="/images/lazrak-20group-20logo-20-281-29.png" alt="A.Lazrak" className="h-8 object-contain" />
              )}
              <div className="h-6 w-px bg-gray-300" />
              {/* Display project status and name dynamically */}
              <div className="flex items-center gap-2 text-black">
                <span className="text-sm font-medium text-gray-600">
                  {currentProject?.status === "opportunite" && "À étudier:"}
                  {currentProject?.status === "rejete" && "Rejeté:"}
                  {currentProject?.status === "etude_todo" && "Étude à faire:"}
                  {currentProject?.status === "etude_doing" && "En étude:"}
                  {currentProject?.status === "retenu" && "Retenu:"}
                  {currentProject?.status === "negociation" && "En négociation:"}
                  {currentProject?.status === "securise" && "Sécurisé:"}
                  {currentProject?.status === "encours" && "En cours:"}
                  {!currentProject && "À étudier:"}
                </span>
                <h1 className="text-lg font-semibold">{currentProject?.name || currentProject?.title || "Chargement..."}</h1>
                <ChevronRight className="w-4 h-4 text-gray-400" />
                <span className="text-base text-gray-700">
                  {activePage === "foncier" && "Foncier"}
                  {activePage === "programme-volumetrie" && "Programme et volumétrie"}
                  {activePage === "programme-commercial" && "Programme commercial"}
                  {activePage === "calendrier" && "Calendrier"}
                  {activePage === "parametre" && "Paramètre"}
                  {activePage === "tranche" && "Tranche"}
                  {activePage === "projet" && "Projet"}
                  {activePage === "pourcentage-condition" && "Pourcentage condition"}
                  {activePage === "structure" && "Structure"}
                  {activePage === "calcul-tva" && "Calcul TVA"}
                  {activePage === "calcul-is" && "Calcul IS"}
                  {activePage === "simulation" && "Simulation"}
                  {activePage === "actionnaire" && "Actionnaire"}
                  {activePage === "kpi-business-plan" && "KPI Business Plan"}
                </span>
              </div>
            </div>
          </div>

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
                  <p className="text-sm font-semibold text-black">Utilisateur</p>
                  <p className="text-xs text-gray-500">user@example.com</p>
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
                    onClick={() => {
                      setShowUserMenu(false)
                      alert("Déconnexion réussie")
                    }}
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
        </header>

        {showUserMenu && <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />}

        {/* Page content with scrolling */}
        <div className="flex-1 overflow-y-auto p-8 scrollbar-hide">{renderContent()}</div>
      </main>

      {/* Modal de confirmation de suppression */}
      {showDeleteConfirm && deleteConfirmData && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-6">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full border border-black p-6">
            <div className="flex items-center justify-center w-12 h-12 rounded-full bg-red-100 mx-auto mb-4">
              <span className="text-2xl">⚠️</span>
            </div>
            <h3 className="text-lg font-semibold text-black text-center mb-2">Confirmer la suppression</h3>
            <p className="text-sm text-gray-600 text-center mb-6">
              {deleteConfirmType === "document"
                ? `Voulez-vous vraiment supprimer le document "${deleteConfirmData.fileName || "ce fichier"}" ?`
                : "Voulez-vous vraiment supprimer cet échéancier ?"}
            </p>
            <div className="flex gap-3">
              <Button
                onClick={() => {
                  setShowDeleteConfirm(false)
                  setDeleteConfirmType(null)
                  setDeleteConfirmData(null)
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
    </div>
  )
}
