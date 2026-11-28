import React from 'react';
import {
  PackagePlus,
  ClipboardCheck,
  FileText,
  Layers,
  Package
} from 'lucide-react';
import { ModuleCard, ModuleSection } from '../../components/common';
import '../../styles/ModulesPage.css';

export const Estoque: React.FC = () => {
  return (
    <div className="modules-page">
      <div className="page-header">
        <div className="page-header-icon">
          <Package size={24} />
        </div>
        <div className="page-header-content">
          <h1 className="page-title">Estoque</h1>
          <p className="page-subtitle">Cadastro de produtos, lançamentos de estoque e manifesto de notas</p>
        </div>
      </div>

      <ModuleSection title="Produtos">
        <ModuleCard
          icon={<Package size={22} />}
          title="Produtos"
          path="/estoque/produtos"
        />
        <ModuleCard
          icon={<Layers size={22} />}
          title="Grupos"
          path="/estoque/grupos"
        />
      </ModuleSection>

      <ModuleSection title="Lançamentos">
        <ModuleCard
          icon={<PackagePlus size={22} />}
          title="Entrada de nota"
          path="/estoque/entradas"
        />
        <ModuleCard
          icon={<ClipboardCheck size={22} />}
          title="Balanço de estoque"
          path="/estoque/ajustes"
        />
      </ModuleSection>

      <ModuleSection title="Fiscal">
        <ModuleCard
          icon={<FileText size={22} />}
          title="Manifesto do destinatário (MD-e)"
          path="/estoque/manifesto"
        />
      </ModuleSection>
    </div>
  );
};
