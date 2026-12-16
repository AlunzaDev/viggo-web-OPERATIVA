import { Button, HeartbeatSummary, ModuleHeartbeatCard } from "@alunzadev/viggo-ui";
import { useState, type ComponentProps } from "react";
import { FaBroadcastTower } from "react-icons/fa";
import { resolveHeartbeatStatus } from "@alunzadev/viggo-contracts";
import { type ParkingEntity } from "../../../domain/entities/parking.entity";
import { type ModuleEntity } from "../../../domain/entities/module.entity";
import { formatDateTime } from "./DeviceHeartbeatPage.helpers";

type HeartbeatProjectPanelProps = {
  linkedProject: ParkingEntity | null;
  summary: ComponentProps<typeof HeartbeatSummary>["summary"];
  modules: ModuleEntity[];
  selectedModuleId: string | null;
  onPreview: (moduleId: string) => void;
  onDetail: (moduleId: string) => void;
};

/** The linked project with a card per visible module; it can be collapsed. */
export function HeartbeatProjectPanel({
  linkedProject,
  summary,
  modules,
  selectedModuleId,
  onPreview,
  onDetail,
}: HeartbeatProjectPanelProps) {
  const [isProjectExpanded, setIsProjectExpanded] = useState(true);

  return (
    <section className="device-heartbeat-workspace">
      <header className="device-heartbeat-projects-toolbar">
        <div>
          <span>Proyectos</span>
          <strong>{linkedProject ? "1 visible" : "0 visibles"}</strong>
        </div>
      </header>

      {linkedProject ? (
        <article
          className={`device-heartbeat-project ${
            isProjectExpanded ? "is-expanded" : "is-collapsed"
          }`}
        >
          <button
            type="button"
            className="device-heartbeat-project__toggle"
            onClick={() => setIsProjectExpanded((value) => !value)}
            aria-expanded={isProjectExpanded}
          >
            <div className="device-heartbeat-project__header">
              <div>
                <h2>{linkedProject.nombre}</h2>
                <p>{linkedProject.identificador}</p>
              </div>
              <HeartbeatSummary summary={summary} />
            </div>
            <span className="device-heartbeat-project__chevron">
              {isProjectExpanded ? "˄" : "˅"}
            </span>
          </button>

          {isProjectExpanded ? (
            <div className="device-heartbeat-project__grid">
              {modules.map((module) => {
                const runtime = module.deviceRuntime;

                return (
                  <ModuleHeartbeatCard
                    key={module.id}
                    nombre={module.nombre}
                    identificador={module.identificador}
                    tipo={module.tipo}
                    status={resolveHeartbeatStatus(runtime)}
                    lastHeartbeatAt={runtime?.lastHeartbeatAt ?? null}
                    selected={selectedModuleId === module.id}
                    onClick={() => onPreview(module.id)}
                    actions={
                      <>
                        <Button
                          size="sm"
                          onClick={() => onPreview(module.id)}
                        >
                          Ver en mapa
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => onDetail(module.id)}
                        >
                          Abrir detalle
                        </Button>
                      </>
                    }
                  >
                    <span className="device-heartbeat-device-card__date">
                      {runtime?.lastHeartbeatAt
                        ? `Último heartbeat: ${formatDateTime(runtime.lastHeartbeatAt)}`
                        : "Sin heartbeat"}
                    </span>
                  </ModuleHeartbeatCard>
                );
              })}
            </div>
          ) : null}
        </article>
      ) : (
        <section className="device-heartbeat-empty device-heartbeat-empty--workspace">
          <FaBroadcastTower />
          <h2>Sin proyecto vinculado</h2>
          <p>
            Esta instalación todavía no tiene un proyecto local listo para
            monitoreo.
          </p>
        </section>
      )}
    </section>
  );
}
