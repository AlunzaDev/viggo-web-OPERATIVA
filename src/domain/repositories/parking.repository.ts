import { ParkingEntity } from "../entities/parking.entity";

export abstract class ParkingRepository {
    abstract getAll(): Promise<ParkingEntity[]>;
}
