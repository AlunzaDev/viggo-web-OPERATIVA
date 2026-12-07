import { ParkingDatasourceImpl } from "../../infrastructure/datasources/parking.datasource.impl";
import { ParkingRepositoryImpl } from "../../infrastructure/repositories/parking.repository.impl";
import { CreateParking } from "../../application/use-cases/parkings/create-parking.usecase";
import { DeleteParking } from "../../application/use-cases/parkings/delete-parking.usecase";
import { GetParkingsPage } from "../../application/use-cases/parkings/get-parkings-page.usecase";
import { UpdateParking } from "../../application/use-cases/parkings/update-parking.usecase";

const parkingDatasource = new ParkingDatasourceImpl();
const parkingRepository = new ParkingRepositoryImpl(parkingDatasource);

export const createParkingUseCase = new CreateParking(parkingRepository);
export const updateParkingUseCase = new UpdateParking(parkingRepository);
export const deleteParkingUseCase = new DeleteParking(parkingRepository);
export const getParkingsPageUseCase = new GetParkingsPage(parkingRepository);