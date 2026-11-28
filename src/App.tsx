import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  HeartPulse,
  Home,
  MessageCircle,
  ScanBarcode,
  User as UserIcon,
  Utensils,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomeDashboard } from './components/HomeDashboard';
import { ChatWorkspace } from './components/ChatWorkspace';
import { VisualDiary } from './components/VisualDiary';
import { ScannerAndFoods } from './components/ScannerAndFoods';
import { GlycemiaTracker } from './components/GlycemiaTracker';
import { BloodPressureTracker } from './components/BloodPressureTracker';
import { ProfileView } from './components/ProfileView';
import { QuickOnboardingCard } from './components/QuickOnboardingCard';
import { DoctorReportModal } from './components/DoctorReportModal';
import { OfflineIndicator } from './components/PWAControls';
import { useNutriData } from './hooks/useNutriData';
import {
  computeResetWellnessState,
  computeToggledFocusState,
  getProfileCapabilities,
  type FocusModuleId,
} from './services/profileCapabilities';
import type { NavTab, OpenFoodFactsProduct } from './types/nutrition';

const LARGE_TEXT_KEY = 'nutrisenso_large_text_v1';
const HIGH_CONTRAST_KEY = 'nutrisenso_high_contrast_v1';

interface NavActionItem {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  isActive: boolean;
  onSelect: () => void;
}

function NutriSensoShell() {
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [diarySection, setDiarySection] = useState<'pasti' | 'piano'>('pasti');
  const [autoOpenMealComposer, setAutoOpenMealComposer] = useState(false);
  const [returnToPlanner, setReturnToPlanner] = useState(false);
  const [showDoctorReport, setShowDoctorReport] = useState(false);
  const [pendingProductForChat, setPendingProductForChat] = useState<OpenFoodFactsProduct | null>(
    null,
  );
  const [pendingQuickQuestion, setPendingQuickQuestion] = useState<string | null>(null);

  const [largeText, setLargeText] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LARGE_TEXT_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [highContrast, setHighContrast] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(HIGH_CONTRAST_KEY);
      if (saved !== null) return saved === 'true';
      return window.matchMedia?.('(prefers-contrast: more)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (largeText) {
      root.classList.add('large-text');
    } else {
      root.classList.remove('large-text');
    }
    try {
      localStorage.setItem(LARGE_TEXT_KEY, String(largeText));
    } catch {
      // Ignore storage errors
    }
  }, [largeText]);

  useEffect(() => {
    const root = document.documentElement;
    if (highContrast) {
      root.classList.add('high-contrast');
    } else {
      root.classList.remove('high-contrast');
    }
    try {
      localStorage.setItem(HIGH_CONTRAST_KEY, String(highContrast));
    } catch {
      // Ignore storage errors
    }
  }, [highContrast]);

  // Reset page scroll cleanly to top whenever switching sections
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  useEffect(() => {
    const handleErase = () => {
      setLargeText(false);
      setHighContrast(false);
      setShowDoctorReport(false);
      setActiveTab('home');
    };
    window.addEventListener('nutrisenso:data-erased', handleErase);
    return () => window.removeEventListener('nutrisenso:data-erased', handleErase);
  }, []);

  const toggleLargeText = () => setLargeText((prev) => !prev);
  const toggleHighContrast = () => setHighContrast((prev) => !prev);

  const {
    user,
    cloudSynced,
    authError,
    profile,
    energyProfile,
    mealNutritionMap,
    meals,
    glucoseReadings,
    bloodPressureReadings,
    chatMessages,
    scannedProducts,
    onboardingCompleted,
    waterGlassesToday,
    customFoods,
    loginGoogle,
    logout,
    updateProfile,
    updateEnergyProfile,
    completeOnboarding,
    incrementWaterGlass,
    decrementWaterGlass,
    addCustomFood,
    removeCustomFood,
    addMeal,
    updateMeal,
    removeMeal,
    addGlucoseReading,
    removeGlucoseReading,
    addBloodPressureReading,
    removeBloodPressureReading,
    addChatMessage,
    recordScannedProduct,
    exportAllUserData,
    eraseAllUserData,
  } = useNutriData();

  const capabilities = useMemo(
    () => getProfileCapabilities(profile, energyProfile.enabled),
    [profile, energyProfile.enabled],
  );

  const hasAnyClinicalTracker = capabilities.showGlycemia || capabilities.showBloodPressure;
  const bothClinicalTrackersActive =
    capabilities.showGlycemia && capabilities.showBloodPressure;

  // Desktop Top Navigation (always 5 or 6 crisp single-line links)
  const desktopNavItems = useMemo<NavActionItem[]>(() => {
    const items: NavActionItem[] = [
      {
        key: 'home',
        label: 'Oggi',
        icon: Home,
        isActive: activeTab === 'home',
        onSelect: () => setActiveTab('home'),
      },
      {
        key: 'chat',
        label: 'Guida',
        icon: MessageCircle,
        isActive: activeTab === 'chat',
        onSelect: () => setActiveTab('chat'),
      },
      {
        key: 'diario',
        label: 'Diario',
        icon: Utensils,
        isActive: activeTab === 'diario',
        onSelect: () => setActiveTab('diario'),
      },
      {
        key: 'scanner',
        label: 'Scanner',
        icon: ScanBarcode,
        isActive: activeTab === 'scanner',
        onSelect: () => setActiveTab('scanner'),
      },
    ];

    if (bothClinicalTrackersActive) {
      items.push({
        key: 'misure',
        label: 'Misure',
        icon: HeartPulse,
        isActive: activeTab === 'glicemia' || activeTab === 'pressione',
        onSelect: () => {
          if (activeTab !== 'glicemia' && activeTab !== 'pressione') {
            setActiveTab('glicemia');
          }
        },
      });
    } else if (capabilities.showGlycemia) {
      items.push({
        key: 'glicemia',
        label: 'Glicemia',
        icon: Activity,
        isActive: activeTab === 'glicemia',
        onSelect: () => setActiveTab('glicemia'),
      });
    } else if (capabilities.showBloodPressure) {
      items.push({
        key: 'pressione',
        label: 'Pressione',
        icon: HeartPulse,
        isActive: activeTab === 'pressione',
        onSelect: () => setActiveTab('pressione'),
      });
    }

    items.push({
      key: 'profilo',
      label: 'Profilo',
      icon: UserIcon,
      isActive: activeTab === 'profilo',
      onSelect: () => setActiveTab('profilo'),
    });

    return items;
  }, [
    activeTab,
    bothClinicalTrackersActive,
    capabilities.showBloodPressure,
    capabilities.showGlycemia,
  ]);

  // Mobile Bottom Bar stays spacious (always strictly 5 tabs):
  // - When no clinical trackers are active: Oggi · Guida · Diario · Scanner · Profilo
  // - When Glicemia/Pressione is active: Oggi (with top [Oggi | Guida] switcher) · Diario · Scanner · Misure/Glicemia/Pressione · Profilo
  const mobileNavItems = useMemo<NavActionItem[]>(() => {
    if (!hasAnyClinicalTracker) {
      return desktopNavItems;
    }

    const clinicalItem: NavActionItem = bothClinicalTrackersActive
      ? {
          key: 'misure',
          label: 'Misure',
          icon: HeartPulse,
          isActive: activeTab === 'glicemia' || activeTab === 'pressione',
          onSelect: () => {
            if (activeTab !== 'glicemia' && activeTab !== 'pressione') {
              setActiveTab('glicemia');
            }
          },
        }
      : capabilities.showGlycemia
        ? {
            key: 'glicemia',
            label: 'Glicemia',
            icon: Activity,
            isActive: activeTab === 'glicemia',
            onSelect: () => setActiveTab('glicemia'),
          }
        : {
            key: 'pressione',
            label: 'Pressione',
            icon: HeartPulse,
            isActive: activeTab === 'pressione',
            onSelect: () => setActiveTab('pressione'),
          };

    return [
      {
        key: 'home',
        label: 'Oggi',
        icon: Home,
        isActive: activeTab === 'home' || activeTab === 'chat',
        onSelect: () => setActiveTab('home'),
      },
      {
        key: 'diario',
        label: 'Diario',
        icon: Utensils,
        isActive: activeTab === 'diario',
        onSelect: () => setActiveTab('diario'),
      },
      {
        key: 'scanner',
        label: 'Scanner',
        icon: ScanBarcode,
        isActive: activeTab === 'scanner',
        onSelect: () => setActiveTab('scanner'),
      },
      clinicalItem,
      {
        key: 'profilo',
        label: 'Profilo',
        icon: UserIcon,
        isActive: activeTab === 'profilo',
        onSelect: () => setActiveTab('profilo'),
      },
    ];
  }, [
    activeTab,
    bothClinicalTrackersActive,
    capabilities.showGlycemia,
    desktopNavItems,
    hasAnyClinicalTracker,
  ]);

  useEffect(() => {
    if (activeTab === 'glicemia' && !capabilities.showGlycemia) {
      setActiveTab(capabilities.showBloodPressure ? 'pressione' : 'home');
    } else if (activeTab === 'pressione' && !capabilities.showBloodPressure) {
      setActiveTab(capabilities.showGlycemia ? 'glicemia' : 'home');
    }
  }, [activeTab, capabilities.showGlycemia, capabilities.showBloodPressure]);

  const handleToggleFocusModule = async (moduleId: FocusModuleId) => {
    const { nextProfile, nextEnergy } = computeToggledFocusState(profile, energyProfile, moduleId);
    updateEnergyProfile(nextEnergy);
    await updateProfile(nextProfile);
  };

  const handleResetWellness = async () => {
    const { nextProfile, nextEnergy } = computeResetWellnessState(profile, energyProfile);
    updateEnergyProfile(nextEnergy);
    await updateProfile(nextProfile);
  };

  const handleSendProductToChat = (product: OpenFoodFactsProduct) => {
    setPendingProductForChat(product);
    setActiveTab('chat');
  };

  const handleAskQuickQuestion = (question: string) => {
    setPendingQuickQuestion(question);
    setActiveTab('chat');
  };

  const handleOpenProfileFromPlanner = () => {
    setReturnToPlanner(true);
    setActiveTab('profilo');
  };

  const handleReturnToPlanner = () => {
    setReturnToPlanner(false);
    setDiarySection('piano');
    setActiveTab('diario');
  };

  return (
    <div className="min-h-dvh bg-[#FAF7F2] text-[#1F2922] flex flex-col">
      {/* Warm Mediterranean Top Bar (Strict 3-Zone Contract) */}
      <header className="no-print sticky top-0 z-30 h-[54px] md:h-16 bg-[#FAF7F2]/92 backdrop-blur-md border-b border-[#E8DFD1]">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="font-editorial text-xl font-semibold tracking-tight text-[#1F2922] whitespace-nowrap shrink-0"
          >
            NutriSenso
          </button>

          {/* Zone 2: Clean single-line text navigation links (Desktop) */}
          <nav
            aria-label="Navigazione principale"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {desktopNavItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={item.onSelect}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  item.isActive
                    ? 'text-[#1E6B4B] border-[#1E6B4B]'
                    : 'text-[#56645B] border-transparent hover:text-[#1F2922]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => setActiveTab('profilo')}
                className="min-h-[44px] px-3.5 py-1.5 rounded-xl border border-[#DDD3C3] bg-white text-xs font-semibold text-[#1F2922] hover:bg-[#F5EFE5] transition-colors whitespace-nowrap shrink-0"
              >
                {(user.displayName || 'Account').split(' ')[0]}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void loginGoogle()}
                className="min-h-[44px] px-4 py-1.5 rounded-xl bg-[#1E6B4B] text-white text-xs font-semibold hover:bg-[#17553B] transition-colors whitespace-nowrap shrink-0"
              >
                Accedi
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Responsive Content Workspace */}
      <main
        className={`flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-4 md:pt-5 pb-24 md:pb-8 ${
          showDoctorReport ? 'no-print' : ''
        }`}
      >
        {/* Mobile 1-Tap Switcher between Oggi & Guida Chat when clinical tracker takes a bottom-bar slot */}
        {hasAnyClinicalTracker && (activeTab === 'home' || activeTab === 'chat') && (
          <div className="md:hidden mb-4 inline-flex p-1 bg-[#EFE8DC] rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('home')}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                activeTab === 'home'
                  ? 'bg-white text-[#14241B] shadow-xs'
                  : 'text-[#526358] hover:text-[#14241B]'
              }`}
            >
              <Home className="w-4 h-4" />
              <span>Oggi</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                activeTab === 'chat'
                  ? 'bg-white text-[#14241B] shadow-xs'
                  : 'text-[#526358] hover:text-[#14241B]'
              }`}
            >
              <MessageCircle className="w-4 h-4" />
              <span>Guida chat</span>
            </button>
          </div>
        )}

        {/* Convenient Segmented Switcher when both Glicemia and Pressione are active */}
        {bothClinicalTrackersActive && (activeTab === 'glicemia' || activeTab === 'pressione') && (
          <div className="mb-5 inline-flex p-1 bg-[#EFE8DC] rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('glicemia')}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                activeTab === 'glicemia'
                  ? 'bg-white text-[#14241B] shadow-xs'
                  : 'text-[#526358] hover:text-[#14241B]'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>Glicemia</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pressione')}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                activeTab === 'pressione'
                  ? 'bg-white text-[#14241B] shadow-xs'
                  : 'text-[#526358] hover:text-[#14241B]'
              }`}
            >
              <HeartPulse className="w-4 h-4" />
              <span>Pressione</span>
            </button>
          </div>
        )}

        {activeTab === 'home' && (
          <div className="space-y-5">
            {!onboardingCompleted && (
              <QuickOnboardingCard
                profile={profile}
                energyProfile={energyProfile}
                onToggleFocusModule={handleToggleFocusModule}
                onResetWellness={handleResetWellness}
                onSaveProfile={updateProfile}
                onComplete={completeOnboarding}
              />
            )}
            <HomeDashboard
              profile={profile}
              energyProfile={energyProfile}
              mealNutritionMap={mealNutritionMap}
              meals={meals}
              glucoseReadings={glucoseReadings}
              bloodPressureReadings={bloodPressureReadings}
              waterGlassesToday={waterGlassesToday}
              largeText={largeText}
              onToggleLargeText={toggleLargeText}
              onIncrementWater={incrementWaterGlass}
              onDecrementWater={decrementWaterGlass}
              onOpenDoctorReport={() => setShowDoctorReport(true)}
              onAskQuickQuestion={handleAskQuickQuestion}
              onQuickLogMeal={() => {
                setReturnToPlanner(false);
                setDiarySection('pasti');
                setAutoOpenMealComposer(true);
                setActiveTab('diario');
              }}
              onOpenWeeklyPlan={() => {
                setReturnToPlanner(false);
                setDiarySection('piano');
                setActiveTab('diario');
              }}
              onNavigate={(tab) => {
                setReturnToPlanner(false);
                setActiveTab(tab);
              }}
            />
          </div>
        )}

        {activeTab === 'chat' && (
          <ChatWorkspace
            profile={profile}
            energyProfile={energyProfile}
            mealNutritionMap={mealNutritionMap}
            messages={chatMessages}
            meals={meals}
            glucoseReadings={glucoseReadings}
            bloodPressureReadings={bloodPressureReadings}
            pendingProduct={pendingProductForChat}
            pendingQuickQuestion={pendingQuickQuestion}
            onClearPendingProduct={() => setPendingProductForChat(null)}
            onClearPendingQuickQuestion={() => setPendingQuickQuestion(null)}
            onAddMessage={addChatMessage}
            onNavigate={setActiveTab}
          />
        )}

        {activeTab === 'diario' && (
          <VisualDiary
            profile={profile}
            energyProfile={energyProfile}
            mealNutritionMap={mealNutritionMap}
            meals={meals}
            customFoods={customFoods}
            initialSection={diarySection}
            autoOpenComposer={autoOpenMealComposer}
            onConsumedAutoOpen={() => setAutoOpenMealComposer(false)}
            onAddMeal={addMeal}
            onUpdateMeal={updateMeal}
            onDeleteMeal={removeMeal}
            onAddCustomFood={addCustomFood}
            onRemoveCustomFood={removeCustomFood}
            onOpenProfileFromPlanner={handleOpenProfileFromPlanner}
            onOpenProfile={() => {
              setReturnToPlanner(false);
              setActiveTab('profilo');
            }}
          />
        )}

        {activeTab === 'scanner' && (
          <ScannerAndFoods
            profile={profile}
            customFoods={customFoods}
            scannedHistory={scannedProducts}
            onRecordScan={recordScannedProduct}
            onSendProductToChat={handleSendProductToChat}
            onLogProductAsMeal={addMeal}
            onDeleteMeal={removeMeal}
          />
        )}

        {activeTab === 'glicemia' && capabilities.showGlycemia && (
          <GlycemiaTracker
            profile={profile}
            readings={glucoseReadings}
            meals={meals}
            onAddReading={addGlucoseReading}
            onDeleteReading={removeGlucoseReading}
            onUpdateWearableSource={async (source) => {
              await updateProfile({ ...profile, wearableSource: source });
            }}
            onOpenDoctorReport={() => setShowDoctorReport(true)}
          />
        )}

        {activeTab === 'pressione' && capabilities.showBloodPressure && (
          <BloodPressureTracker
            readings={bloodPressureReadings}
            onAddReading={addBloodPressureReading}
            onDeleteReading={removeBloodPressureReading}
            onOpenDoctorReport={() => setShowDoctorReport(true)}
          />
        )}

        {activeTab === 'profilo' && (
          <ProfileView
            user={user}
            cloudSynced={cloudSynced}
            authError={authError}
            profile={profile}
            energyProfile={energyProfile}
            largeText={largeText}
            onToggleLargeText={toggleLargeText}
            highContrast={highContrast}
            onToggleHighContrast={toggleHighContrast}
            onToggleFocusModule={handleToggleFocusModule}
            onResetWellness={handleResetWellness}
            onLoginGoogle={loginGoogle}
            onLogout={logout}
            onSaveProfile={updateProfile}
            onUpdateEnergyProfile={updateEnergyProfile}
            onOpenDoctorReport={() => setShowDoctorReport(true)}
            onExportData={exportAllUserData}
            onEraseAllData={eraseAllUserData}
            returnLabel={returnToPlanner ? 'Torna al Piano settimanale LARN' : undefined}
            onReturn={returnToPlanner ? handleReturnToPlanner : undefined}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Tab Bar (Always spacious: strictly 5 tabs) */}
      <nav
        aria-label="Navigazione mobile"
        className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#FFFDF9]/95 backdrop-blur-md border-t border-[#E8DFD1] pb-safe"
      >
        <div className="grid grid-cols-5 h-16 items-center">
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={item.onSelect}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 transition-colors ${
                  item.isActive ? 'text-[#1E6B4B]' : 'text-[#66736A]'
                }`}
              >
                <Icon className="w-[22px] h-[22px]" />
                <span className="text-[11px] font-semibold tracking-tight leading-none">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {showDoctorReport && (
        <DoctorReportModal
          profile={profile}
          energyProfile={energyProfile}
          mealNutritionMap={mealNutritionMap}
          meals={meals}
          glucoseReadings={glucoseReadings}
          bloodPressureReadings={bloodPressureReadings}
          onClose={() => setShowDoctorReport(false)}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <NutriSensoShell />
    </ErrorBoundary>
  );
}
