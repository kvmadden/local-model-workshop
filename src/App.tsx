import { useState, useRef, useEffect } from 'react';
import { TabType } from './types/workshop';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { TaskWizard } from './components/TaskWizard';
import { ModelCatalog } from './components/ModelCatalog';
import { UseCaseStudio } from './components/UseCaseStudio';
import { OllamaDetector } from './components/OllamaDetector';
import { HardwareAdvisor } from './components/HardwareAdvisor';
import { ShortcutsStudio } from './components/ShortcutsStudio';
import { BenchmarkStudio } from './components/BenchmarkStudio';
import { FlowCanvas } from './components/FlowCanvas';
import { StepCard } from './components/StepCard';
import { Step, ExecutionStatus } from './types/flow';
import { FlowRunner } from './engine/flowRunner';

function ErrorTrigger() {
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('triggerError') === 'true') {
    throw new Error('Simulated runtime error for ErrorBoundary E2E testing');
  }
  return null;
}

export function App({ initialTab = 'builder' }: { initialTab?: TabType } = {}) {
  const [activeTab, setActiveTab] = useState<TabType>(initialTab);
  const [lightTheme, setLightTheme] = useState(false)

  // Flow Builder Canvas state
  const [flowTitle, setFlowTitle] = useState('Linear Model Flow');
  const [initialInput, setInitialInput] = useState('Sample input text for the first step');
  const [flowStatus, setFlowStatus] = useState<ExecutionStatus>('idle');
  const [steps, setSteps] = useState<Step[]>([
    {
      id: 'step-0',
      name: 'Step 1: Summarize',
      prompt: 'Summarize the following topic: {{input}}',
      modelConfig: {
        provider: 'mock',
        model: 'mock-gpt-4o',
        temperature: 0.7,
        maxTokens: 500,
      },
      status: 'idle',
      output: '',
    },
  ]);

  const stepsRef = useRef(steps);
  useEffect(() => {
    stepsRef.current = steps;
  }, [steps]);

  const updateStepsState = (newSteps: Step[] | ((prev: Step[]) => Step[])) => {
    setSteps((prev) => {
      const next = typeof newSteps === 'function' ? newSteps(prev) : newSteps;
      stepsRef.current = next;
      return next;
    });
  };

  const handleAddStep = () => {
    updateStepsState((prev) => {
      let counter = prev.length;
      let newId = `step-${counter}`;
      while (prev.some((s) => s.id === newId)) {
        counter++;
        newId = `step-${counter}`;
      }

      const newStep: Step = {
        id: newId,
        name: `Step ${prev.length + 1}: Process`,
        prompt: prev.length === 0 ? 'Process: {{input}}' : `Process: {{step${prev.length}.output}}`,
        modelConfig: {
          provider: 'mock',
          model: 'mock-gpt-4o',
          temperature: 0.7,
          maxTokens: 500,
        },
        status: 'idle',
        output: '',
      };
      return [...prev, newStep];
    });
  };

  const handleUpdateStep = (index: number, updated: Step) => {
    updateStepsState((prev) => {
      const next = [...prev];
      next[index] = updated;
      return next;
    });
  };

  const handleMoveUp = (index: number) => {
    if (index === 0) return;
    updateStepsState((prev) => {
      const next = [...prev];
      const temp = next[index - 1];
      next[index - 1] = next[index];
      next[index] = temp;
      return next;
    });
  };

  const handleMoveDown = (index: number) => {
    if (index >= stepsRef.current.length - 1) return;
    updateStepsState((prev) => {
      const next = [...prev];
      const temp = next[index + 1];
      next[index + 1] = next[index];
      next[index] = temp;
      return next;
    });
  };

  const handleDeleteStep = (index: number) => {
    if (stepsRef.current.length <= 1) return;
    updateStepsState((prev) => prev.filter((_, i) => i !== index));
  };

  const handleRunFlow = async () => {
    if (flowStatus === 'running') return;
    setFlowStatus('running');

    const currentFlow = {
      id: 'flow-1',
      name: flowTitle,
      initialInput,
      steps: stepsRef.current,
    };

    const runner = new FlowRunner();
    try {
      const result = await runner.runFlow(currentFlow, {
        onStateChange: (_state, updatedFlow) => {
          updateStepsState(updatedFlow.steps);
        },
      });
      setFlowStatus(result.state.status);
      updateStepsState(result.flow.steps);
    } catch {
      setFlowStatus('error');
    }
  };

  const handleRunStep = async (index: number) => {
    if (flowStatus === 'running') return;
    setFlowStatus('running');

    const currentFlow = {
      id: 'flow-1',
      name: flowTitle,
      initialInput,
      steps: stepsRef.current,
    };

    const runner = new FlowRunner();
    try {
      const result = await runner.runSingleStep(currentFlow, index, {
        onStateChange: (_state, updatedFlow) => {
          updateStepsState(updatedFlow.steps);
        },
      });
      updateStepsState(result.flow.steps);
    } catch {
      // Step error recorded in runner
    } finally {
      setFlowStatus('idle');
    }
  };

  return (
    <div
      data-testid="app-container"
      data-theme={(activeTab === 'builder' || activeTab === 'benchmark') && lightTheme ? 'light' : 'dark'}
      className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans antialiased"
    >
      <Header activeTab={activeTab} onTabChange={setActiveTab} />
      {(activeTab === 'builder' || activeTab === 'benchmark') && <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-3 flex justify-end">
        <button
          type="button"
          onClick={() => setLightTheme(value => !value)}
          className="min-h-[44px] px-4 rounded-lg border border-slate-700 bg-slate-800 text-slate-100 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500"
        >
          {lightTheme ? 'Use dark theme' : 'Use light theme'}
        </button>
      </div>}

      <ErrorBoundary>
        <main className="flex-1 max-w-6xl w-full mx-auto p-4 sm:p-6 space-y-6">
          <ErrorTrigger />
          {activeTab !== 'builder' && activeTab !== 'benchmark' && <Hero />}

          {activeTab !== 'builder' && activeTab !== 'benchmark' && <OllamaDetector />}

          {activeTab === 'wizard' && <TaskWizard />}

          {activeTab === 'catalog' && <ModelCatalog />}

          {activeTab === 'studio' && <UseCaseStudio />}

          {activeTab === 'hardware' && <HardwareAdvisor />}

          {activeTab === 'shortcuts' && <ShortcutsStudio />}

          {activeTab === 'benchmark' && <BenchmarkStudio />}

          {activeTab === 'builder' && (
            <FlowCanvas
              flowTitle={flowTitle}
              onFlowTitleChange={setFlowTitle}
              initialInput={initialInput}
              onInitialInputChange={setInitialInput}
              onAddStep={handleAddStep}
              onRunFlow={handleRunFlow}
              flowStatus={flowStatus}
            >
              {steps.map((step, idx) => (
                <StepCard
                  key={step.id || idx}
                  index={idx}
                  totalSteps={steps.length}
                  step={step}
                  onUpdateStep={(updated) => handleUpdateStep(idx, updated)}
                  onMoveUp={() => handleMoveUp(idx)}
                  onMoveDown={() => handleMoveDown(idx)}
                  onDeleteStep={() => handleDeleteStep(idx)}
                  onRunStep={() => handleRunStep(idx)}
                  flowStatus={flowStatus}
                />
              ))}
            </FlowCanvas>
          )}
        </main>
      </ErrorBoundary>

      <footer className="border-t border-slate-900 bg-slate-950 py-4 px-6 text-center text-xs text-slate-400">
        Local AI Model Tester &bull; All rights reserved &bull; Public label excerpts and synthetic examples, see source licenses
      </footer>
    </div>
  );
}

export default App;
