import React from 'react';
import { Banknote, ClipboardCheck, DollarSign } from 'lucide-react';
import { ModuleCard, ModuleSection } from '../../components/common';
import '../../styles/ModulesPage.css';

export const Financeiro: React.FC = () => {
  return (
    <div className="modules-page">
      <div className="page-header">
        <div className="page-header-icon">
          <DollarSign size={24} />
        </div>
        <div className="page-header-content">
          <h1 className="page-title">Financeiro</h1>
          <p className="page-subtitle">Contas a receber e conferência de caixa</p>
        </div>
      </div>

      <ModuleSection title="Operações">
        <ModuleCard
          icon={<Banknote size={22} />}
          title="Contas a receber"
          path="/financeiro/contas-a-receber"
        />
        <ModuleCard
          icon={<ClipboardCheck size={22} />}
          title="Conferência de caixa"
          path="/financeiro/conferencia-de-caixa"
        />
      </ModuleSection>
    </div>
  );
};
