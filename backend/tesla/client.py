"""Tesla Fleet API client with OAuth token management."""

import json
import re
import time
import logging
from pathlib import Path
from typing import Optional
from urllib.parse import urlencode

import httpx

from config import Settings, settings
from services import setup_store

logger = logging.getLogger(__name__)

# Tesla Fleet API regional endpoints look like:
#   https://fleet-api.prd.na.vn.cloud.tesla.com   (North America)
#   https://fleet-api.prd.eu.vn.cloud.tesla.com   (Europe / UK)
# On a region mismatch Tesla replies HTTP 421 with the correct regional base
# URL in the body. This pattern extracts it so we can re-point the client.
_REGION_BASE_URL_RE = re.compile(r"https://fleet-api\.prd\.[a-z]+\.vn\.cloud\.tesla\.com")


class TeslaAuthError(Exception):
    """Raised when Tesla authentication fails."""
    pass


class TeslaAPIError(Exception):
    """Raised when a Tesla API call fails."""
    def __init__(self, message: str, status_code: int = 0):
        self.status_code = status_code
        super().__init__(message)


class TeslaFleetClient:
    """Client for Tesla Fleet API with automatic token refresh."""

    SCOPES = "openid energy_device_data energy_cmds vehicle_device_data vehicle_charging_cmds offline_access"

    def __init__(self):
        self._access_token: Optional[str] = None
        self._refresh_token: Optional[str] = None
        self._token_expiry: float = 0
        self._energy_site_id: Optional[str] = None
        self._http_client: Optional[httpx.AsyncClient] = None
        # Regional Fleet API base URL. Defaults to the configured base (NA), but
        # is updated from a 421 region-redirect and persisted so EU/UK/APAC
        # accounts keep talking to the right datacenter across restarts.
        self._api_base_url: str = settings.tesla_api_base_url
        self._load_tokens()

    def _load_tokens(self):
        """Load saved tokens from disk."""
        token_file = Path(settings.tesla_token_file)
        if token_file.exists():
            try:
                data = json.loads(token_file.read_text())
                self._access_token = data.get("access_token")
                self._refresh_token = data.get("refresh_token")
                self._token_expiry = data.get("token_expiry", 0)
                self._energy_site_id = data.get("energy_site_id")
                # Restore the previously-discovered regional base URL, if any.
                saved_base = data.get("api_base_url")
                if saved_base:
                    self._api_base_url = saved_base
                logger.info("Loaded Tesla tokens from %s", token_file)
            except (json.JSONDecodeError, KeyError) as e:
                logger.warning("Failed to load tokens: %s", e)
        # Also check env/settings overrides
        if settings.tesla_access_token:
            self._access_token = settings.tesla_access_token
        if settings.tesla_refresh_token:
            self._refresh_token = settings.tesla_refresh_token
        if settings.tesla_energy_site_id:
            self._energy_site_id = settings.tesla_energy_site_id
        # An explicit GRIDMIND_TESLA_API_BASE_URL override always wins (escape
        # hatch). Pydantic only reports a non-default value when it differs from
        # the NA default, so honoring it here keeps it authoritative over any
        # base URL persisted from a prior 421 redirect.
        env_base = settings.tesla_api_base_url
        if env_base and env_base != Settings.model_fields["tesla_api_base_url"].default:
            self._api_base_url = env_base

    def _save_tokens(self):
        """Persist tokens to disk."""
        token_file = Path(settings.tesla_token_file)
        token_file.parent.mkdir(parents=True, exist_ok=True)
        data = {
            "access_token": self._access_token,
            "refresh_token": self._refresh_token,
            "token_expiry": self._token_expiry,
            "energy_site_id": self._energy_site_id,
            "api_base_url": self._api_base_url,
        }
        token_file.write_text(json.dumps(data, indent=2))
        logger.info("Saved Tesla tokens to %s", token_file)

    @property
    def is_authenticated(self) -> bool:
        """Check if we have valid credentials."""
        return bool(self._access_token)

    @property
    def energy_site_id(self) -> Optional[str]:
        return self._energy_site_id

    @energy_site_id.setter
    def energy_site_id(self, value: str):
        self._energy_site_id = value
        self._save_tokens()

    async def get_http_client(self) -> httpx.AsyncClient:
        """Get or create an async HTTP client bound to the current region."""
        if self._http_client is None or self._http_client.is_closed:
            self._http_client = httpx.AsyncClient(
                base_url=self._api_base_url,
                timeout=30.0,
            )
        return self._http_client

    async def _switch_region(self, new_base_url: str):
        """Re-point the HTTP client at a new regional base URL and persist it."""
        if new_base_url == self._api_base_url:
            return
        logger.info(
            "Tesla 421 region redirect: switching base URL from %s to %s",
            self._api_base_url, new_base_url,
        )
        self._api_base_url = new_base_url
        if self._http_client and not self._http_client.is_closed:
            await self._http_client.aclose()
        self._http_client = None  # recreated lazily by get_http_client()
        self._save_tokens()

    async def close(self):
        """Close the HTTP client."""
        if self._http_client and not self._http_client.is_closed:
            await self._http_client.aclose()

    # --- OAuth Flow ---

    def get_auth_url(self, state: str = "gridmind") -> str:
        """Generate the Tesla OAuth authorization URL."""
        params = {
            "response_type": "code",
            "client_id": setup_store.get_tesla_client_id(),
            "redirect_uri": setup_store.get_tesla_redirect_uri(),
            "scope": self.SCOPES,
            "state": state,
        }
        return f"{settings.tesla_auth_url}/authorize?{urlencode(params)}"

    async def exchange_code(self, authorization_code: str) -> dict:
        """Exchange an authorization code for access + refresh tokens."""
        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{settings.tesla_auth_url}/token",
                data={
                    "grant_type": "authorization_code",
                    "client_id": setup_store.get_tesla_client_id(),
                    "client_secret": setup_store.get_tesla_client_secret(),
                    "code": authorization_code,
                    "redirect_uri": setup_store.get_tesla_redirect_uri(),
                },
            )

        if response.status_code != 200:
            raise TeslaAuthError(
                f"Token exchange failed ({response.status_code}): {response.text}"
            )

        data = response.json()
        self._access_token = data["access_token"]
        self._refresh_token = data.get("refresh_token")
        self._token_expiry = time.time() + data.get("expires_in", 28800)
        self._save_tokens()

        logger.info("Successfully authenticated with Tesla Fleet API")
        return data

    async def refresh_access_token(self):
        """Refresh the access token using the refresh token."""
        if not self._refresh_token:
            raise TeslaAuthError("No refresh token available. Re-authenticate required.")

        async with httpx.AsyncClient() as client:
            response = await client.post(
                f"{settings.tesla_auth_url}/token",
                data={
                    "grant_type": "refresh_token",
                    "client_id": setup_store.get_tesla_client_id(),
                    "refresh_token": self._refresh_token,
                },
            )

        if response.status_code != 200:
            raise TeslaAuthError(
                f"Token refresh failed ({response.status_code}): {response.text}"
            )

        data = response.json()
        self._access_token = data["access_token"]
        if "refresh_token" in data:
            self._refresh_token = data["refresh_token"]
        self._token_expiry = time.time() + data.get("expires_in", 28800)
        self._save_tokens()

        logger.info("Refreshed Tesla access token")

    async def _ensure_token(self):
        """Ensure we have a valid access token, refreshing if needed."""
        if not self._access_token:
            raise TeslaAuthError("Not authenticated. Please complete OAuth setup.")

        # Refresh if token expires within 5 minutes
        if self._token_expiry and time.time() > (self._token_expiry - 300):
            await self.refresh_access_token()

    # --- API Calls ---

    async def _request(self, method: str, endpoint: str, _retry_count: int = 0, **kwargs) -> dict:
        """Make an authenticated API request with retry logic.

        Handles:
          - 401: refresh token and retry (up to 2 attempts)
          - 421: region mismatch — re-point client at the correct regional
            endpoint (from the response body) and retry once
          - 429: rate limited — exponential backoff and retry
          - 503: service unavailable — backoff and retry
        """
        import asyncio

        MAX_RETRIES = 3

        await self._ensure_token()
        client = await self.get_http_client()

        headers = {
            "Authorization": f"Bearer {self._access_token}",
            "Content-Type": "application/json",
        }

        response = await client.request(method, endpoint, headers=headers, **kwargs)

        # 401 Unauthorized — refresh token and retry
        if response.status_code == 401:
            if _retry_count < 2:
                logger.warning("Got 401 on %s, refreshing token (attempt %d)...", endpoint, _retry_count + 1)
                try:
                    await self.refresh_access_token()
                except TeslaAuthError:
                    if _retry_count == 0:
                        # Network blip during refresh — wait and try once more
                        await asyncio.sleep(2)
                        try:
                            await self.refresh_access_token()
                        except TeslaAuthError:
                            raise
                    else:
                        raise
                return await self._request(method, endpoint, _retry_count=_retry_count + 1, **kwargs)
            # Exhausted retries
            raise TeslaAPIError(
                f"Authentication failed after {_retry_count + 1} attempts: {response.text}",
                status_code=401,
            )

        # 421 Misdirected Request — Tesla account lives in another region.
        # The response body carries the correct regional base URL; switch to it
        # and retry once. Guard with _retry_count to avoid an infinite loop if
        # the new endpoint also returns 421.
        if response.status_code == 421 and _retry_count < 1:
            match = _REGION_BASE_URL_RE.search(response.text)
            if match:
                await self._switch_region(match.group(0))
                return await self._request(method, endpoint, _retry_count=_retry_count + 1, **kwargs)
            logger.warning(
                "Got 421 on %s but could not find a regional base URL in response: %s",
                endpoint, response.text[:300],
            )

        # 429 Rate Limited / 503 Service Unavailable — backoff and retry
        if response.status_code in (429, 503) and _retry_count < MAX_RETRIES:
            # Use Retry-After header if present, otherwise exponential backoff
            retry_after = response.headers.get("Retry-After")
            if retry_after and retry_after.isdigit():
                delay = min(int(retry_after), 60)
            else:
                delay = min(2 ** (_retry_count + 1), 30)  # 2s, 4s, 8s ... max 30s
            logger.warning(
                "Got %d on %s, retrying in %ds (attempt %d/%d)",
                response.status_code, endpoint, delay, _retry_count + 1, MAX_RETRIES,
            )
            await asyncio.sleep(delay)
            return await self._request(method, endpoint, _retry_count=_retry_count + 1, **kwargs)

        if response.status_code >= 400:
            raise TeslaAPIError(
                f"API error {response.status_code}: {response.text}",
                status_code=response.status_code,
            )

        return response.json()

    async def get(self, endpoint: str, **kwargs) -> dict:
        return await self._request("GET", endpoint, **kwargs)

    async def post(self, endpoint: str, **kwargs) -> dict:
        return await self._request("POST", endpoint, **kwargs)

    # --- Energy Site Discovery ---

    async def list_energy_sites(self) -> list[dict]:
        """List all energy products (Powerwall sites) on the account."""
        data = await self.get("/api/1/products")
        sites = []
        for product in data.get("response", []):
            if "energy_site_id" in product:
                sites.append({
                    "energy_site_id": str(product["energy_site_id"]),
                    "site_name": product.get("site_name", "Unknown"),
                    "battery_count": product.get("battery_count", 0),
                    "resource_type": product.get("resource_type", ""),
                })
        return sites

    async def auto_discover_site(self) -> str:
        """Discover and set the energy site ID automatically."""
        sites = await self.list_energy_sites()
        if not sites:
            raise TeslaAPIError("No energy sites found on this account.")
        # Use the first site with batteries
        site = next((s for s in sites if s["battery_count"] > 0), sites[0])
        self._energy_site_id = site["energy_site_id"]
        self._save_tokens()
        logger.info("Auto-discovered energy site: %s (%s)", site["site_name"], self._energy_site_id)
        return self._energy_site_id

    def _site_url(self, path: str = "") -> str:
        """Build the energy site API URL."""
        if not self._energy_site_id:
            raise TeslaAPIError("No energy site configured. Run setup first.")
        return f"/api/1/energy_sites/{self._energy_site_id}{path}"


# Singleton client instance
tesla_client = TeslaFleetClient()
