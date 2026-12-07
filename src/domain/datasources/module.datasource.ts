import { ModuleEntity } from "../entities/module.entity";
import { CreateModuleDto } from "../../application/dtos/module/create-module.dto";
import { UpdateModuleDto } from "../../application/dtos/module/update-module.dto";

export type ModuleRemoteSupportSessionUrl = {
    url: string;
    loginUrl: string;
    targetUrl: string;
    viewMode: number;
    expiresInSeconds: number;
    deviceId?: string;
    deviceName?: string;
    projectId?: string;
    projectName?: string;
};

export abstract class ModuleDatasource {
    abstract getAll(projectId?: string): Promise<ModuleEntity[]>;
    abstract create(createModuleDto: CreateModuleDto): Promise<ModuleEntity>;
    abstract updateById(updateModuleDto: UpdateModuleDto): Promise<ModuleEntity>;
    abstract deleteById(id: string): Promise<void>;
    abstract approveDeviceBinding(id: string, fingerprint?: string): Promise<ModuleEntity>;
    abstract rejectDeviceBinding(id: string, fingerprint?: string): Promise<ModuleEntity>;
    abstract reopenDeviceBinding(id: string, fingerprint?: string): Promise<ModuleEntity>;
    abstract resetDeviceBinding(id: string): Promise<ModuleEntity>;
    abstract resolveRemoteSupportDevice(id: string): Promise<ModuleEntity>;
    abstract createRemoteSupportSessionUrl(id: string, viewMode?: number): Promise<ModuleRemoteSupportSessionUrl>;
    abstract createProjectRemoteSupportSessionUrl(projectId: string): Promise<ModuleRemoteSupportSessionUrl>;
}
