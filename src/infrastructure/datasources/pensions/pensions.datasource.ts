import { api } from "../../http/axios.instance";
import { normalizePensionsPage } from "./pensions.mapper";

export const loadPensionsPage = async (
  page: number,
  pageSize: number,
  search: string,
) => {
  const response = await api.get("/api/pensiones", {
    params: {
      page,
      limit: pageSize,
      search: search.trim() || undefined,
    },
  });

  return normalizePensionsPage(response.data, page, pageSize);
};
