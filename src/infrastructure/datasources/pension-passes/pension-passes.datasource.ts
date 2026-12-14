import { api } from "../../http/axios.instance";
import { normalizePensionPassCollection } from "./pension-passes.mapper";

export const loadPensionPasses = async () => {
  const response = await api.get("/api/pension-pass");
  return normalizePensionPassCollection(response.data);
};
