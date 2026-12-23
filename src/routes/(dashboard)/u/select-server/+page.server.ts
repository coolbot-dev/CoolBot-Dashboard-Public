export async function load({ parent }) {
  // Use servers from parent layout - no need to reload
  const { servers } = await parent();
  
  return {
    basePath: "u",
    servers: servers || []
  }
}



