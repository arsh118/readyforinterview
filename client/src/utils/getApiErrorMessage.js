const NETWORK_ERROR_MESSAGE =
  'Cannot reach the server. Make sure the backend is running and MongoDB is connected.';

const getApiErrorMessage = (error, fallbackMessage = 'Something went wrong') => {
  if (error?.response?.data?.message) {
    return error.response.data.message;
  }

  if (error?.code === 'ERR_NETWORK' || !error?.response) {
    return NETWORK_ERROR_MESSAGE;
  }

  return fallbackMessage;
};

export default getApiErrorMessage;
