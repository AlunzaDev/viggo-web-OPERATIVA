import { ParkingDatasourceImpl } from "../../infrastructure/datasources/parking.datasource.impl";
import { ParkingRepositoryImpl } from "../../infrastructure/repositories/parking.repository.impl";
import { GetParkings } from "../../application/use-cases/parkings/get-parkings.usecase";

const parkingDatasource = new ParkingDatasourceImpl();
const parkingRepository = new ParkingRepositoryImpl(parkingDatasource);

export const getParkingsUseCase = new GetParkings(parkingRepository);
