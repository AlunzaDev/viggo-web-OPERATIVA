import { ParkingDatasource } from "../../domain/datasources/parking.datasource";
import { ParkingEntity } from "../../domain/entities/parking.entity";
import { ParkingRepository } from "../../domain/repositories/parking.repository";

export class ParkingRepositoryImpl implements ParkingRepository {
    private readonly datasource: ParkingDatasource;

    constructor(datasource: ParkingDatasource) {
        this.datasource = datasource;
    }

    getAll(): Promise<ParkingEntity[]> {
        return this.datasource.getAll();
    }
}
