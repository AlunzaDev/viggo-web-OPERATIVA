import { ParkingEntity } from "../entities/parking.entity";

export abstract class ParkingDatasource {
    abstract getAll(): Promise<ParkingEntity[]>;
}
